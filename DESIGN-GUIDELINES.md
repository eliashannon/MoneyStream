MoneyStream — Permanent Design Reference
Primary Visual Reference
Use [NEWEST DESIGN REQUEST.png](./NEWEST%20DESIGN%20REQUEST.png) as the current visual
reference for MoneyStream. It establishes the intended layout, proportions, spacing,
typography, and overall user experience; follow the emerald palette below.
Mandatory Design Requirements
Whenever developing or modifying MoneyStream’s frontend:
1. Refer to NEWEST DESIGN REQUEST.png as the current visual reference.
2. Maintain the established emerald, deep forest, and soft-white color scheme.
3. Maintain consistent card styling, rounded corners, borders, and shadows.
4. Maintain the established sidebar and navigation structure.
5. Maintain consistent typography and financial data presentation.
6. Do not independently redesign existing components without a reason.
7. New pages must follow the same design language.
8. New components must visually integrate with the existing dashboard.
9. Avoid introducing unrelated colors, layouts, or visual styles.
10. Prioritize consistency across the entire application.
Official Color Palette
● Primary Emerald: #059669
● Secondary Green: #10B981
● Deep Forest: #064E3B
● Mint Accent: #D8F5E8
● Background: #F4F8F6
● Card Background: #FFFFFF
● Primary Text: #10251D
● Secondary Text: #64776D
● Borders: #E1ECE5
The dark theme uses #06131D for the page background, #0D202B for cards, and #00D99A
for primary actions. Preserve distinct semantic and financial-category colors.
Design Consistency
The dashboard reference is the source of truth for the visual direction.
When implementing new features, preserve the established MoneyStream design system.
Do not allow individual pages to develop inconsistent styling.

Before considering frontend work complete, compare the implementation against
NEWEST DESIGN REQUEST.png.
The objective is to maintain one cohesive, professional financial application.
.github/copilot-instructions.md
MoneyStream — GitHub Copilot Instructions
Before making any frontend changes, read:
DESIGN-GUIDELINES.md
Use NEWEST DESIGN REQUEST.png as the visual reference.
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
