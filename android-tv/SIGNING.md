# Marse OS release signing

Debug builds use the standard Android debug signing key. Production builds require
`MARSE_SIGNING_STORE_FILE` (absolute path to the release PKCS#12 key) and
`MARSE_SIGNING_PASSWORD` (set in the process environment, never a project file).
The release alias is `marse-release`. Keep the private file and password outside
this repository. Make a secure backup of both; the certificate fingerprint in
`signing-certificate.sha256` is public and is used to verify every release.

GitHub Actions uses repository Actions secrets `MARSE_SIGNING_KEY_B64` and
`MARSE_SIGNING_PASSWORD`. It restores the private key in the runner temporary
directory for the signed release, runs TypeScript checks and logic tests, verifies
the APK signing certificate, then publishes the release and update manifest.

## First install after key migration

The original signing key was exposed in Git history and must not be used again.
A device with an APK signed using the original key cannot install an APK with the
new signing identity directly over it.

1. Export Marse OS settings using backup/export, and retain the backup outside
   the app's private storage.
2. On TV, use **Restore Google TV / stock launcher** before removing Marse OS.
   Confirm that the stock HOME screen works, including after pressing HOME.
3. Uninstall the old Marse OS app.
4. Install the new signed APK from the repository Releases page.
5. Import the settings and verify the launcher in safe/accessibility mode first.
   Future releases signed by the new key can be installed as normal updates.

Never place release keys or passwords in source control. The old key may still
exist in public Git history, but rotating to the new key avoids trusting it for
future installs. Do not rewrite repository history without a separate plan.
