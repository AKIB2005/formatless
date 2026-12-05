# Privacy model

Formatless has no upload endpoint, telemetry, analytics, account system, persistent document history or remote conversion fallback. The frontend does not receive unrestricted filesystem or shell access.

The native conversion adapter accepts validated paths and a fixed operation, creates a per-job temporary directory and isolated LibreOffice profile, disables macros through the controlled headless invocation, preserves the original, verifies the generated PDF, copies it to the user-selected destination and removes temporary workspaces after success or failure.

## Current limitations

Phase 1 does not yet provide OS-level sandboxing or a verified Windows firewall/network deny rule for the LibreOffice process. The app must not claim that it does. LibreOffice availability and native process behavior should be verified on a Windows build machine before distribution.
