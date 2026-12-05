# Architecture

`src/` owns UI state and the design system. `src-tauri/src/` owns native capability detection and conversion adapters.

The frontend owns interaction state only. Native operations are exposed as narrow Tauri commands, so browser preview cannot access the filesystem and future engines can implement the same conversion interface.

The conversion contract is job-oriented: validate input, allocate a private temporary workspace, run the selected engine with explicit arguments, verify the output, copy to an explicit destination, then clean up in every terminal state.
