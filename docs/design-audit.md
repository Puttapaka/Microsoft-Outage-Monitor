# Navigation design audit

## Scope

Local Chrome at 1440, 820, 390 and 340 CSS pixels wide, with a 900px window height. The audit covered Overview, Analytics, Regions and Incidents. The regional response was fixed for repeatability. This is a navigation and visual review, not a full accessibility or physical-device certification.

## Findings and changes

| Finding | Change | Result |
|---|---|---|
| The console moved down when leaving Overview. The page title and toolbar used different heights. | Aligned the title row and reserved space for controls. | At 1440px, the console previously started at 164px or 202px. It now starts at 165px on all four pages. At 390px, the previous 206px and 228px positions are now both 222px. |
| Keys crossed each other and briefly stretched as the console folded. | Used one 350ms timeline for camera, panel height and keys. Separate the two banks horizontally before merging them. | A reversal starts from the current positions. The WebGL drawing buffer stays allocated during the fold. |
| The selected page was indicated by an underline that jumped instantly. | Slide the underline, mark the current page for assistive technology, and show keyboard focus. | After five rapid selections, a single panel remained visible with the correct page name. |
| Page content appeared abruptly. | Use a short directional entrance and overlapping fade. Preload the Analytics and Regions UI on menu hover or focus. | The console remains mounted. Reduced motion skips travel and folding. |
| The narrowest toolbar extended beyond its available width during review. | Compact the controls at 380px and below. Increase mobile control height and widen compact service targets. | No horizontal scrolling across all 16 page and viewport combinations. Mobile menu buttons measured 48px high and Check now measured 42px. |

## Repeat the review

Run the local server and execute `node frontend/navigation-test.mjs` in the repository root. The check covers position, overflow, menu selection, fast changes, keyboard navigation and reduced motion. It writes desktop and phone captures to the temporary directory.

## Remaining checks

Test touch precision on a physical phone and WebGL performance on older devices. A full keyboard, screen reader and contrast review of charts and dialogs remains separate from this navigation pass.
