MoneyStream — Permanent Design System & Visual Guidelines
Document: DESIGN-GUIDELINES.md
 Status: Permanent Project Design Specification
 Product: MoneyStream
 Primary Visual Reference: NEWEST DESIGN REQUEST.png

1. DESIGN AUTHORITY
NEWEST DESIGN REQUEST.png is the official visual reference and primary source of truth for MoneyStream’s visual identity.
Every frontend development task must follow this reference.
The image establishes the intended:
Overall visual identity.
Layout composition.
Component proportions.
Information hierarchy.
Spacing and alignment.
Typography.
Card composition.
Navigation appearance.
Financial data presentation.
Overall user experience.
The official emerald color palette and visual enhancements defined in this document must be incorporated into that design.
IMPORTANT: Do not interpret the reference image as merely a color inspiration. It is the visual standard that the application must work toward reproducing.
The objective is to create a premium, commercially competitive fintech application with the visual quality of a professionally art-directed financial product.
Do not simplify the reference into generic dashboard components.
2. CORE DESIGN PHILOSOPHY
MoneyStream must communicate:
Financial confidence.
Professionalism.
Clarity.
Modern technology.
Simplicity without sacrificing sophistication.
Trust and security.
Premium product quality.
The design aesthetic is:
Premium Emerald Fintech + Atmospheric Gradients + Layered Surfaces + Luminous Data Visualization + Refined Interaction Design.
The application must not look like a generic administrative dashboard or a collection of default HTML components.
Visual quality is a permanent development requirement, not an optional enhancement.
3. OFFICIAL BRAND COLOR PALETTE
The following colors establish MoneyStream’s official visual identity.
Primary brand colors
Name
Hex
Primary Emerald
#059669
Secondary Green
#10B981
Deep Forest
#064E3B
Mint Accent
#D8F5E8
Bright Emerald
#00D99A
Soft Mint
#70E6BE

Light theme
Element
Color
Page Background
#F4F8F6
Primary Card
#FFFFFF
Secondary Surface
#F0F8F4
Primary Text
#10251D
Secondary Text
#64776D
Borders
#E1ECE5
Primary Action
#059669
Positive Indicator
#059669

Dark theme
Element
Color
Page Background
#06131D
Sidebar
#081923
Primary Card
#0D202B
Elevated Surface
#122A35
Primary Text
#F3F8F6
Secondary Text
#A2B8B0
Borders
rgba(120, 190, 165, 0.14)
Primary Action
#00D99A
Positive Indicator
#00D99A

These colors are official starting tokens. Additional tonal variations are permitted when they improve depth, contrast, and visual consistency.
Do not introduce unrelated brand colors.
Preserve distinct semantic and financial-category colors for income, expenses, investments, warnings, and other meaningful information.
4. GRADIENT AND ATMOSPHERIC DESIGN SYSTEM
This section is especially important.
MoneyStream must use sophisticated gradients as a defining part of its visual identity.
Do not rely exclusively on flat backgrounds, solid green buttons, or green card borders.
4.1 Atmospheric background gradients
The dark theme must incorporate subtle emerald and teal illumination.
Use multiple large, soft radial gradients that create ambient lighting behind the interface.
Example:
background:
  radial-gradient(
    ellipse at 15% 10%,
    rgba(0, 217, 154, 0.15),
    transparent 45%
  ),
  radial-gradient(
    ellipse at 85% 75%,
    rgba(0, 150, 110, 0.10),
    transparent 45%
  ),
  #06131D;
Requirements:
Large, soft gradient transitions.
No harsh boundaries.
Predominantly navy background.
Subtle emerald illumination.
Consistent appearance across application pages.
The light theme should use corresponding pale mint and soft green illumination without reducing readability.
4.2 Emerald gradient surfaces
Use carefully selected emerald-to-teal gradients for:
Primary financial summary cards.
Important financial highlights.
Primary action buttons.
Selected interactive elements.
Relevant visual emphasis.
Example:
background: linear-gradient(
  125deg,
  #087A5B 0%,
  #00B887 52%,
  #16D9A0 100%
);
Avoid using the same gradient everywhere.
Gradient intensity should communicate visual importance.
4.3 Card surface gradients
Standard cards should use subtle tonal gradients rather than identical flat backgrounds.
Example:
background: linear-gradient(
  145deg,
  #142E38 0%,
  #0D202B 55%,
  #0A1B25 100%
);
Cards must have appropriate contrast against their surrounding backgrounds.
5. DEPTH, ELEVATION AND GLASSMORPHISM
Visual depth is a defining part of the MoneyStream aesthetic.
Use multiple surface elevations to distinguish:
Main application background.
Navigation surfaces.
Primary cards.
Secondary cards.
Interactive elements.
Floating panels.
Modals and dropdowns.
Shadows and highlights
Use restrained ambient shadows and subtle inner highlights.
Example:
box-shadow:
  0 10px 30px rgba(0, 0, 0, 0.18),
  inset 0 1px 0 rgba(255, 255, 255, 0.035);
Glassmorphism
Use glassmorphism selectively for:
Dropdown menus.
Notification panels.
Floating controls.
Modal overlays.
Selected navigation elements.
Example:
background: rgba(16, 43, 49, 0.78);
backdrop-filter: blur(18px);
border: 1px solid rgba(125, 220, 185, 0.13);
Do not apply excessive transparency or blur to financial information cards.
Readability and accessibility always take priority.
6. COMPONENT DESIGN STANDARDS
All components must follow a unified visual language.
6.1 Cards
Cards must feature:
Consistent corner radii.
Carefully selected surface colors.
Appropriate elevation.
Refined borders.
Consistent internal spacing.
Clear typography hierarchy.
Proper icon placement.
Not every card should look identical.
Use visual hierarchy to distinguish primary financial information from secondary information.
Avoid repetitive green accent bars on every card.
6.2 Buttons
Create a unified button system.
Primary buttons
Emerald gradients.
Refined shadows.
Strong contrast.
Subtle hover illumination.
Clear pressed states.
Secondary buttons
Elevated surface treatments.
Subtle borders.
Restrained hover effects.
Tertiary buttons
Minimal visual weight.
Clear typography.
Appropriate interaction feedback.
Destructive buttons
Semantic red styling.
Clear confirmation behavior where appropriate.
All buttons must have appropriate default, hover, focus, active, disabled, and loading states.
6.3 Inputs and forms
Custom-style:
Text inputs.
Search fields.
Dropdowns.
Date selectors.
Amount fields.
Toggles.
Checkboxes.
Form validation.
Error states.
Inputs must visually belong to the same design system.
Avoid default browser-looking controls.
6.4 Modals and editing workflows
Editing interfaces are part of the product experience.
Use:
Refined modal surfaces.
Appropriate backdrop treatments.
Consistent form spacing.
Clearly differentiated actions.
Smooth opening and closing.
Mobile-friendly bottom sheets where appropriate.
Editing should feel like a polished financial application, not a generic form.
7. TYPOGRAPHY AND VISUAL HIERARCHY
Use a consistent typography system.
Suggested desktop hierarchy:
Main page heading: 28–36px.
Section headings: 20–24px.
Card headings: 15–18px.
Financial figures: 24–36px.
Supporting text: 13–15px.
Suggested mobile hierarchy:
Main heading: 25–29px.
Section headings: 18–21px.
Card headings: 14–16px.
Financial figures: 23–28px.
Supporting text: 12–14px.
Financial values should be prominent without making every other element oversized.
Use consistent font weights, line heights, and numerical alignment.
8. FINANCIAL DATA VISUALIZATION
Charts are a major part of MoneyStream and must receive the same design attention as the dashboard.
Requirements:
Emerald chart lines.
Subtle luminous effects.
Gradient area fills.
Transparent gradient fades.
Minimal grid lines.
Professional tooltips.
Clear legends.
Proper axis labels.
Consistent financial color coding.
Responsive sizing.
Interactive data exploration.  
Example chart fill: 
<linearGradient id="incomeGradient" x1="0" y1="0" x2="0" y2="1">
  <stop offset="0%" stop-color="#00D99A" stop-opacity="0.35"/>
  <stop offset="100%" stop-color="#00D99A" stop-opacity="0.01"/>
</linearGradient>
Income, expenses, savings, investments, and other financial categories must retain distinguishable semantic colors.
Charts must adapt to both themes.
Never replace functional charts with static visual representations.
9. PAGE-SPECIFIC DESIGN REQUIREMENTS
Every page must maintain the same visual identity.
Dashboard
The dashboard is the primary visual centerpiece.
It should communicate a complete financial overview through:
Total Balance.
Income.
Expenses.
Savings rate.
Cash flow.
Spending Breakdown.
Recent transactions.
Account overview.
Follow the layout and composition of the official PNG reference.
Transactions
Include refined transaction rows, merchant icons, filtering controls, search, editing interfaces, and financial amount styling.
Analytics
Use sophisticated chart cards, reporting-period controls, clear visualization hierarchy, and interactive drill-down experiences.
Accounts
Provide elegant account cards, institution identification, account balances, and aggregate financial information.
Budgets
Use visually clear spending progress, category indicators, remaining balances, and meaningful warnings.
Goals
Use attractive savings progress cards, target information, completion indicators, and clear actions.
Settings
Maintain a professional settings interface with consistent forms, navigation, controls, and theme preferences.
New pages must follow the same design system.
10. RESPONSIVE AND MOBILE DESIGN
Mobile is a first-class MoneyStream experience.
Do not simply shrink the desktop interface.
Requirements:
Purpose-built responsive layouts.
Appropriate card density.
Readable financial figures.
Proper touch targets.
Responsive chart interactions.
Refined mobile navigation.
Correct device safe-area handling.
No horizontal overflow.
No overlapping content.
Mobile-appropriate editing sheets.
Maintain the established navigation structure and information architecture while adapting its presentation to available screen space.
Test common viewport widths, including 360px, 375px, 390px, and 430px.
11. MICRO-INTERACTIONS AND MOTION
Interactions should feel polished and intentional.
Implement:
Smooth button transitions.
Subtle card elevation.
Animated active navigation states.
Refined dropdown transitions.
Smooth modal animations.
Chart interaction feedback.
Loading indicators.
Toast notifications.
Clear pressed states.
Use approximately 150–250ms transitions where appropriate.
Respect reduced-motion preferences.
Avoid excessive animations or effects that interfere with financial workflows.
12. DESIGN TOKENS AND REUSABILITY
Maintain a centralized design system.
Create reusable tokens for:
Colors.
Gradients.
Shadows.
Borders.
Corner radii.
Spacing.
Typography.
Elevation.
Animation timing.
Use shared CSS variables and reusable component styles.
Do not independently hardcode unrelated colors or styling values across individual pages.
Dark and light modes must use the same component architecture with appropriate theme-specific tokens.
Changing the theme must consistently update the entire application.
13. ACCESSIBILITY AND PERFORMANCE
Visual sophistication must not compromise usability.
Requirements:
Appropriate contrast.
Visible focus states.
Keyboard accessibility.
Accessible labels.
Reduced-motion support.
Readable chart information.
Appropriate touch-target dimensions.
Efficient CSS effects.
No unnecessary animations.
Avoid expensive backdrop filters on large scrolling surfaces.
14. VISUAL QUALITY ASSURANCE
Before considering frontend work complete, compare the implementation against NEWEST DESIGN REQUEST.png.
Do not rely solely on whether the application functions correctly.
Evaluate:
Overall visual similarity.
Layout proportions.
Card composition.
Gradient quality.
Background lighting.
Typography.
Spacing.
Chart presentation.
Button styling.
Navigation.
Mobile appearance.
Light and dark theme consistency.
Capture actual application screenshots and compare them against the reference.
Identify specific visual differences and correct them.
Do not claim visual completion simply because the correct colors have been applied.
15. NON-NEGOTIABLE DESIGN RULES
NEWEST DESIGN REQUEST.png remains the permanent visual authority.
Maintain the official emerald, deep forest, and soft-white identity.
Use sophisticated gradients and layered surfaces.
Maintain consistent typography and spacing.
Maintain established navigation and application architecture.
New pages must integrate with the same design system.
Do not introduce unrelated visual styles.
Do not default to generic flat dashboard styling.
Do not use excessive green borders as a substitute for visual depth.
Do not sacrifice readability for decorative effects.
Do not remove existing functionality to achieve a visual result.
Final objective: MoneyStream must look and feel like one cohesive, premium, modern fintech application across every page, interaction, device, and theme.


