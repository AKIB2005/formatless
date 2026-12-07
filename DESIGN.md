# Formatless design system

## Direction

Formatless is a quiet conversion bench: graphite workspace surfaces, warm paper signals for documents, and electric lime only for trust and action. The central drop zone is the signature moment; navigation and settings remain deliberately restrained.

## Tokens

- Graphite: `#101214` background, `#191C20` panels, `#30353B` dividers.
- Text: `#F4F5F6` primary and `#A3AAB4` secondary. Light mode uses dark ink on white and warm off-white.
- Lime: `#DDF875` for brand surfaces with graphite ink. On light surfaces, actions use `#49651C`.
- Paper: `#F1EEE5` document surface, `#22261F` document ink.
- Shape: squared document surfaces, 8px control corners, no decorative glass or gradients.

## Type

The UI uses the Windows system sans stack for offline reliability and fast startup. The display italic uses the local Georgia serif fallback to create a paper/editorial contrast without external font requests.

## Icon system

`src/icons.tsx` contains the Formatless geometric line icon set: the mark, document types, conversion arrow, privacy shield and utility controls. Icons use a consistent 1.7px stroke and are drawn in code so the runtime has no icon CDN dependency.

## Motion

Motion answers user actions: the drop zone responds to drag entry, selected documents transition into a format row, and the Word-to-PDF state uses two document sheets with indeterminate progress. All continuous motion is short and interruptible; reduced motion collapses transitions and animation.

## Accessibility

The conversion studio keeps selection, output choice, route-specific controls and the result in the existing work area. Previewing is a separate action: the PDF proof shows one page at a time, with fit-page, fit-width and zoom options. Recently rendered pages double as thumbnail navigation without a long strip of eager renders. A PDF preview is a bitmap, not an interactive PDF viewer.

Focus rings are lime and visible, primary actions use plain-language labels, errors use `role=alert`, status uses `role=status`, and mobile layouts collapse the sidebar into an icon rail.
