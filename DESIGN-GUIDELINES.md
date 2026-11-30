MoneyStream — Permanent Design Reference
Primary Visual Reference
Use the latest user-provided dashboard design image as the visual reference for the
MoneyStream application. It establishes the intended layout, proportions, spacing,
typography, and overall user experience; follow the navy-and-blue palette below.
Mandatory Design Requirements
Whenever developing or modifying MoneyStream’s frontend:
1. Refer to the latest user-provided dashboard design image when available.
2. Maintain the established midnight-navy, blue, and white color scheme.
3. Maintain consistent card styling, rounded corners, borders, and shadows.
4. Maintain the established sidebar and navigation structure.
5. Maintain consistent typography and financial data presentation.
6. Do not independently redesign existing components without a reason.
7. New pages must follow the same design language.
8. New components must visually integrate with the existing dashboard.
9. Avoid introducing unrelated colors, layouts, or visual styles.
10. Prioritize consistency across the entire application.
Official Color Palette
● Primary Navy: #071326
● Secondary Navy: #0D1C33
● Primary Blue: #287CFA
● Accent Blue: #4995FF
● Light Blue: #C8DCFF
● Background: #F4F7FC
● Card Background: #FFFFFF
● Primary Text: #111827
● Secondary Text: #52647E
● Borders: #DCE5F1
The dark theme uses #071326 for the page background, #0D1C33 for cards and surfaces,
and #287CFA for primary actions. Preserve semantic success, warning, and danger colors.
Design Consistency
The dashboard reference is the source of truth for the visual direction.
When implementing new features, preserve the established MoneyStream design system.
Do not allow individual pages to develop inconsistent styling.

Before considering frontend work complete, compare the implementation against the latest
dashboard design image.
The objective is to maintain one cohesive, professional financial application.
.github/copilot-instructions.md
MoneyStream — GitHub Copilot Instructions
Before making any frontend changes, read:
DESIGN-GUIDELINES.md
Use the latest user-provided dashboard design image as the visual reference when available.
Treat these files as the permanent design requirements for MoneyStream.
All new pages, components, and frontend modifications must follow the established
MoneyStream design system.
Do not introduce a new visual identity or independently redesign existing components.
Preserve the existing application architecture and phased development strategy.
Current development strategy:
● Frontend development first.
● Browser-based IndexedDB persistence.
● No SQL database or backend implementation yet.
● Future Plaid integration compatibility.
● Future migration to secure SQL-backed storage.
Always respect these requirements when modifying the project.
