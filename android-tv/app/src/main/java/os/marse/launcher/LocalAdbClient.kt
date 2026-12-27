package os.marse.launcher

import android.content.Context
import android.util.Base64
import java.io.ByteArrayOutputStream
import java.io.DataInputStream
import java.io.File
import java.io.OutputStream
import java.math.BigInteger
import java.net.InetSocketAddress
import java.net.Socket
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.security.KeyFactory
import java.security.KeyPair
import java.security.KeyPairGenerator
import java.security.interfaces.RSAPublicKey
import java.security.spec.PKCS8EncodedKeySpec
import java.security.spec.X509EncodedKeySpec
import javax.crypto.Cipher

data class AdbShellResult(
    val ok: Boolean,
    val output: String,
    val error: String = ""
)

/**
 * Pure Kotlin local ADB TCP client (127.0.0.1:5555) using standard Android/JDK crypto APIs.
 * Persists a 2048-bit RSA keypair in app-private storage so the user only authorizes Marse OS
 * once on the Android TV "Allow USB debugging?" dialog.
 */
class LocalAdbClient(private val context: Context) {

    fun testConnection(host: String = "127.0.0.1", port: Int = 5555): AdbShellResult {
        val result = runShell(host, port, "echo marse_adb_ok", connectTimeoutMs = 3500, authTimeoutMs = 25000)
        return if (result.ok && result.output.contains("marse_adb_ok")) {
            AdbShellResult(true, "Lokálne ADB je pripojené ($host:$port).")
        } else if (result.ok) {
            AdbShellResult(true, "Lokálne ADB pripojené.")
        } else {
            result
        }
    }

    fun runShell(
        host: String = "127.0.0.1",
        port: Int = 5555,
        command: String,
        connectTimeoutMs: Int = 3000,
        authTimeoutMs: Int = 18000
    ): AdbShellResult {
        val primaryHost = host.trim().ifEmpty { "127.0.0.1" }
        val safePort = port.coerceIn(1, 65535)

        val first = runShellOnce(primaryHost, safePort, command, connectTimeoutMs, authTimeoutMs)
        if (first.ok) return first

        // Auto-recover from transient socket reset after TV sleep or adbd restart
        try {
            Thread.sleep(240L)
        } catch (e: InterruptedException) {
            // Ignore
        }
        val retry = runShellOnce(primaryHost, safePort, command, connectTimeoutMs, authTimeoutMs)
        if (retry.ok) return retry

        // If user saved a stale LAN IP that changed via DHCP, try local TV loopback automatically
        if (primaryHost != "127.0.0.1") {
            val loopback = runShellOnce("127.0.0.1", safePort, command, 1800, authTimeoutMs)
            if (loopback.ok) return loopback
        }

        return retry
    }

    private fun runShellOnce(
        safeHost: String,
        safePort: Int,
        command: String,
        connectTimeoutMs: Int,
        authTimeoutMs: Int
    ): AdbShellResult {
        var socket: Socket? = null
        return try {
            val keyPair = loadOrCreateKeyPair()
            socket = Socket()
            socket.connect(InetSocketAddress(safeHost, safePort), connectTimeoutMs)
            socket.soTimeout = authTimeoutMs

            val input = DataInputStream(socket.getInputStream())
            val output = socket.getOutputStream()

            // 1. Send CNXN banner
            sendPacket(output, CMD_CNXN, A_VERSION, MAX_DATA, "host::marse-os\u0000".toByteArray(Charsets.UTF_8))

            // 2. Complete AUTH handshake if daemon requests it
            var sentSignature = false
            var sentPubKey = false
            var connected = false

            while (!connected) {
                val msg = readPacket(input)
                when (msg.command) {
                    CMD_CNXN -> {
                        connected = true
                    }
                    CMD_AUTH -> {
                        if (msg.arg0 == AUTH_TYPE_TOKEN) {
                            if (!sentSignature) {
                                val signed = signToken(keyPair, msg.payload)
                                sendPacket(output, CMD_AUTH, AUTH_TYPE_SIGNATURE, 0, signed)
                                sentSignature = true
                            } else if (!sentPubKey) {
                                val pubPayload = buildAdbPublicKeyPayload(keyPair.public as RSAPublicKey)
                                sendPacket(output, CMD_AUTH, AUTH_TYPE_RSAPUBLICKEY, 0, pubPayload)
                                sentPubKey = true
                            } else {
                                return AdbShellResult(
                                    false,
                                    "",
                                    "TV odmietol overenie ADB. Povoľte ladenie na obrazovke TV a skúste znova."
                                )
                            }
                        }
                    }
                    else -> {
                        return AdbShellResult(
                            false,
                            "",
                            "Neočakávaná odpoveď lokálneho ADB servera."
                        )
                    }
                }
            }

            // 3. Open shell stream and collect output
            socket.soTimeout = 15000
            val localId = 1
            val openPayload = "shell:$command\u0000".toByteArray(Charsets.UTF_8)
            sendPacket(output, CMD_OPEN, localId, 0, openPayload)

            val stdout = ByteArrayOutputStream()
            var remoteId = 0
            var openFinished = false

            while (!openFinished) {
                val msg = readPacket(input)
                when (msg.command) {
                    CMD_OKAY -> {
                        if (msg.arg1 == localId) {
                            remoteId = msg.arg0
                        }
                    }
                    CMD_WRTE -> {
                        if (msg.arg1 == localId) {
                            remoteId = msg.arg0
                            if (msg.payload.isNotEmpty()) {
                                stdout.write(msg.payload)
                            }
                            sendPacket(output, CMD_OKAY, localId, remoteId, ByteArray(0))
                        }
                    }
                    CMD_CLSE -> {
                        if (msg.arg1 == localId) {
                            val rId = if (remoteId != 0) remoteId else msg.arg0
                            try {
                                sendPacket(output, CMD_CLSE, localId, rId, ByteArray(0))
                            } catch (e: Exception) {
                                // Stream already closed by daemon
                            }
                            openFinished = true
                        }
                    }
                }
            }

            AdbShellResult(true, stdout.toString("UTF-8").trim())
        } catch (e: Exception) {
            val detail = e.localizedMessage.orEmpty()
            val friendly = when {
                detail.contains("ECONNREFUSED", ignoreCase = true) ||
                    detail.contains("refused", ignoreCase = true) ->
                    "Lokálne ADB na $safeHost:$safePort nie je zapnuté. Zapnite Ladenie cez USB / Sieťové ladenie vo Vývojárskych možnostiach TV."
                detail.contains("timed out", ignoreCase = true) ||
                    detail.contains("timeout", ignoreCase = true) ->
                    "Vypršal čas pripojenia k ADB. Ak sa na TV zobrazilo okno „Povoliť ladenie“, potvrďte ho."
                else ->
                    "Nepodarilo sa pripojiť k lokálnemu ADB ($safeHost:$safePort)."
            }
            AdbShellResult(false, "", friendly)
        } finally {
            try {
                socket?.close()
            } catch (e: Exception) {
                // Ignore close error
            }
        }
    }

    private data class AdbPacket(
        val command: Int,
        val arg0: Int,
        val arg1: Int,
        val payload: ByteArray
    )

    private fun sendPacket(
        out: OutputStream,
        command: Int,
        arg0: Int,
        arg1: Int,
        payload: ByteArray
    ) {
        var checksum = 0
        for (b in payload) {
            checksum += (b.toInt() and 0xFF)
        }
        val header = ByteBuffer.allocate(24).order(ByteOrder.LITTLE_ENDIAN).apply {
            putInt(command)
            putInt(arg0)
            putInt(arg1)
            putInt(payload.size)
            putInt(checksum)
            putInt(command xor -1)
        }.array()

        out.write(header)
        if (payload.isNotEmpty()) {
            out.write(payload)
        }
        out.flush()
    }

    private fun readPacket(input: DataInputStream): AdbPacket {
        val headerBytes = ByteArray(24)
        input.readFully(headerBytes)
        val header = ByteBuffer.wrap(headerBytes).order(ByteOrder.LITTLE_ENDIAN)
        val command = header.int
        val arg0 = header.int
        val arg1 = header.int
        val dataLength = header.int
        header.int // crc32
        header.int // magic

        val safeLength = dataLength.coerceIn(0, 512 * 1024)
        val payload = ByteArray(safeLength)
        if (safeLength > 0) {
            input.readFully(payload)
        }
        return AdbPacket(command, arg0, arg1, payload)
    }

    private fun loadOrCreateKeyPair(): KeyPair {
        val privFile = File(context.filesDir, "marse_adb_priv.der")
        val pubFile = File(context.filesDir, "marse_adb_pub.der")

        if (privFile.exists() && pubFile.exists()) {
            try {
                val kf = KeyFactory.getInstance("RSA")
                val priv = kf.generatePrivate(PKCS8EncodedKeySpec(privFile.readBytes()))
                val pub = kf.generatePublic(X509EncodedKeySpec(pubFile.readBytes()))
                return KeyPair(pub, priv)
            } catch (e: Exception) {
                // Regenerate corrupted keys below
            }
        }

        val kpg = KeyPairGenerator.getInstance("RSA")
        kpg.initialize(2048)
        val generated = kpg.generateKeyPair()
        try {
            privFile.writeBytes(generated.private.encoded)
            pubFile.writeBytes(generated.public.encoded)
        } catch (e: Exception) {
            // Continue with in-memory keypair if disk write fails
        }
        return generated
    }

    private fun signToken(keyPair: KeyPair, token: ByteArray): ByteArray {
        val cipher = Cipher.getInstance("RSA/ECB/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, keyPair.private)
        cipher.update(SIGNATURE_PADDING)
        return cipher.doFinal(token)
    }

    private fun buildAdbPublicKeyPayload(pubKey: RSAPublicKey): ByteArray {
        val rawStruct = convertRsaPublicKeyToAdbFormat(pubKey)
        val base64Key = Base64.encodeToString(rawStruct, Base64.NO_WRAP)
        val str = "$base64Key marseos@androidtv\u0000"
        return str.toByteArray(Charsets.UTF_8)
    }

    private fun convertRsaPublicKeyToAdbFormat(pubKey: RSAPublicKey): ByteArray {
        val r32 = BigInteger.ZERO.setBit(32)
        var n = pubKey.modulus
        val r = BigInteger.ZERO.setBit(KEY_LENGTH_WORDS * 32)
        var rr = r.modPow(BigInteger.valueOf(2), n)
        val rem = n.remainder(r32)
        val n0inv = rem.modInverse(r32).negate()

        val myN = IntArray(KEY_LENGTH_WORDS)
        val myRr = IntArray(KEY_LENGTH_WORDS)
        for (i in 0 until KEY_LENGTH_WORDS) {
            val resRr = rr.divideAndRemainder(r32)
            rr = resRr[0]
            myRr[i] = resRr[1].toInt()

            val resN = n.divideAndRemainder(r32)
            n = resN[0]
            myN[i] = resN[1].toInt()
        }

        val buf = ByteBuffer.allocate(524).order(ByteOrder.LITTLE_ENDIAN)
        buf.putInt(KEY_LENGTH_WORDS)
        buf.putInt(n0inv.toInt())
        for (word in myN) {
            buf.putInt(word)
        }
        for (word in myRr) {
            buf.putInt(word)
        }
        buf.putInt(pubKey.publicExponent.toInt())
        return buf.array()
    }

    companion object {
        private const val CMD_CNXN = 0x4e584e43
        private const val CMD_AUTH = 0x48545541
        private const val CMD_OPEN = 0x4e45504f
        private const val CMD_OKAY = 0x59414b4f
        private const val CMD_CLSE = 0x45534c43
        private const val CMD_WRTE = 0x45545257

        private const val A_VERSION = 0x01000000
        private const val MAX_DATA = 4096

        private const val AUTH_TYPE_TOKEN = 1
        private const val AUTH_TYPE_SIGNATURE = 2
        private const val AUTH_TYPE_RSAPUBLICKEY = 3

        private const val KEY_LENGTH_WORDS = 64

        // Standard PKCS#1 v1.5 SHA-1 DigestInfo padding (236 bytes + 20 byte token = 256 bytes)
        private val SIGNATURE_PADDING: ByteArray = ByteArray(236).apply {
            this[0] = 0x00
            this[1] = 0x01
            for (i in 2 until 220) {
                this[i] = 0xFF.toByte()
            }
            this[220] = 0x00
            val digestInfo = byteArrayOf(
                0x30, 0x21, 0x30, 0x09, 0x06, 0x05, 0x2B, 0x0E,
                0x03, 0x02, 0x1A, 0x05, 0x00, 0x04, 0x14
            )
            System.arraycopy(digestInfo, 0, this, 221, digestInfo.size)
        }
    }
}
