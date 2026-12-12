# Visual and interaction direction

Use cinematic isometric framing, distinct silhouettes and stylized, natural materials. Contrast sunlit sandstone and vegetation with cool shadow. Keep the return landmark readable through foreground occlusion. Research the chosen setting with cultural reviewers before assigning sacred imagery or names.

| Role             | Color   |
| ---------------- | ------- |
| Background       | #0A0A0A |
| Action and focus | #FFC400 |
| Panel            | #1A1A1A |
| Divider          | #2B2B2B |
| Text             | #F5F5F0 |
| Secondary        | #A3A3A3 |

Orbitron for titles and Rajdhani for interface text, self-hosted through Fontsource under OFL. Preserve font notices in distributions. The title emblem is original inline geometry. Keep menus sparse. Reserve panels for temporary interactions and use shape and text alongside color.

Landscape only. Portrait replaces the scene with a rotate prompt. When gameplay lands, suspend simulation and release held controls on rotation. Respect safe areas, provide 48 CSS pixel touch targets, keyboard alternatives, reduced motion and readable captions.

Use a client-only React Three Fiber canvas with an orthographic camera. Load glTF/GLB per area, reuse materials, instance repeated props and release resources on transitions. Start with capped pixel ratio and baked lighting. Profile a sustained 30 fps minimum on representative midrange phones before increasing detail. Record creator, source, license, attribution and modifications before importing any asset.
