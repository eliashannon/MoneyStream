MoneyStream — GitHub Copilot Permanent Project Instructions
You are working on MoneyStream, a financial tracking and analytics application.
These instructions apply to every development task within this repository.
1. Mandatory Design Reference
Before making any frontend changes, read:
DESIGN-GUIDELINES.md
Use:
NEWEST DESIGN REQUEST.png
as the permanent visual reference.
These files establish the official MoneyStream design system.
The reference image is the source of truth for layout, proportions, typography, spacing, component composition, and overall visual direction.
The design guidelines define the official color palette, gradients, surfaces, interaction standards, and implementation requirements.
Never treat these files as optional suggestions.
2. Visual Implementation Requirements
Every frontend modification must preserve the MoneyStream design identity.
The required aesthetic is:
Premium emerald fintech.
Atmospheric radial and mesh gradients.
Layered card surfaces.
Refined shadows and highlights.
Sophisticated gradient buttons.
Luminous financial charts.
Restrained glassmorphism.
Consistent typography.
Modern micro-interactions.
Do not default to generic dashboard styling.
Do not simplify the design into flat backgrounds, plain cards, and basic green buttons.
When creating or modifying components, use existing design tokens and shared components whenever possible.
3. Existing Architecture
Before editing files:
Inspect the existing implementation.
Understand the current architecture.
Identify shared components and styles.
Understand existing data flow.
Identify affected pages and dependencies.
Plan the smallest maintainable implementation.
Do not rebuild existing functionality unnecessarily.
Do not introduce duplicate components or styling systems.
4. Preserve Existing Functionality
All changes must preserve working application behavior.
Do not:
Remove existing features.
Replace functional charts with static images.
Hardcode financial calculations.
Break transaction editing.
Break navigation.
Break theme switching.
Break data persistence.
Introduce unnecessary dependencies.
Break GitHub Pages compatibility.
5. Current Development Strategy
The project currently follows a frontend-first development strategy.
Permanent architectural constraints:
Frontend development first.
Browser-based IndexedDB persistence.
No SQL database implementation yet.
No premature backend infrastructure.
Future Plaid integration compatibility.
Future migration to secure SQL-backed storage.
Do not prematurely implement the future backend architecture.
Maintain separation between presentation, application logic, and data persistence.
6. Theme Consistency
Both light and dark themes must receive equal design attention.
All new components must support both themes.
Use centralized theme variables and existing design tokens.
Never introduce isolated colors or hardcoded styles when a reusable token already exists.
Theme switching must update:
Backgrounds.
Cards.
Buttons.
Inputs.
Navigation.
Charts.
Modals.
Dropdowns.
Text.
Borders.
Shadows.
7. Responsive Development
All frontend changes must work across desktop, tablet, and mobile.
Mobile layouts must be intentionally designed rather than simply compressed desktop layouts.
Check:
Overflow.
Navigation.
Safe-area spacing.
Touch targets.
Typography.
Card sizing.
Chart behavior.
Modal behavior.
8. Required Visual Quality Review
For visual changes, do not consider the task complete immediately after writing CSS or HTML.
When browser preview or screenshot tools are available:
Run the application.
Inspect the actual rendered result.
Capture screenshots.
Compare the result against NEWEST DESIGN REQUEST.png.
Identify visual differences.
Correct the differences.
Check both themes.
Check responsive layouts.
If visual inspection is unavailable, state that limitation rather than claiming that the visual result has been verified.
9. Development Workflow
For substantial frontend changes:
Read the permanent design guidelines.
Audit the affected implementation.
Explain the intended changes briefly.
Implement using reusable components and design tokens.
Preserve all existing functionality.
Test the affected interactions.
Inspect the rendered design.
Summarize modified files and any remaining limitations.
Do not stop after making the minimum changes needed for functionality.
Visual quality, consistency, and maintainability are all required.
10. Priority Rule
When making implementation decisions, follow this priority:
Preserve existing functionality and data integrity.
Follow the permanent MoneyStream design guidelines.
Match the official visual reference.
Maintain responsive accessibility and usability.
Keep the implementation modular and maintainable.
Every new feature must look like it was originally designed as part of MoneyStream.

