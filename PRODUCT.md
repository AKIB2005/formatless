# Product

<!-- impeccable:product-schema 1 -->

## Platform

windows desktop (Tauri 2)

## Stack

delegated: React + TypeScript + Vite frontend with Tauri 2 + Rust native adapters, as specified by the Phase 1 brief.

## Users

Privacy-conscious Windows users who need to convert documents without sending files to a server.

## Product Purpose

Formatless converts documents locally on the user's device. Phase 1 makes Word-to-PDF conversion real, observable and understandable while establishing the reusable desktop workspace for future document tools.

## Positioning

The file is processed locally by a native conversion engine, with no upload path and no silent online fallback.

## Operating Context

Users open the desktop app, drag or browse to a document, choose an output destination, run a local conversion, and open the resulting file or folder. The primary environment is a Windows desktop with LibreOffice installed for Office conversion.

## Capabilities and Constraints

- Phase 1 supports genuine local DOCX-to-PDF conversion through LibreOffice headless when available.
- Original files are never overwritten by conversion.
- No authentication, cloud storage, telemetry, remote conversion, audio/video processing, or standalone image editing.
- Future tools may be shown as unavailable, but must not appear functional.
- Progress is indeterminate when the native engine cannot provide a measurable percentage.

## Brand Commitments

- Name: formatless.
- Tagline: Beyond file formats.
- Core promise: Your files never leave your device.
- Premium, privacy-first, open-source and offline-first.

## Evidence on Hand

The Phase 1 implementation brief is the source of truth. No customer evidence, commercial claims, or production benchmarks are supplied and must not be fabricated.

## Product Principles

- Local by construction, not by marketing copy.
- Tell the user what is happening and what is possible.
- Preserve originals and make outputs explicit.
- A calm, focused workspace beats a crowded toolbox.

## Accessibility & Inclusion

Keyboard navigation, visible focus, sufficient contrast, reduced-motion support, responsive layouts, and actionable errors are required for Phase 1.
