# Enterplan — Brand Identity & UI/UX Design System

> **Note for AI Agents (Claude Code):**
> This document serves as the single source of truth for the visual identity, color tokens, typography, and component styling of the **Enterplan** web platform. When refactoring or generating UI components, strictly adhere to the CSS variables, Tailwind tokens, and architectural aesthetics defined below.

---

## 1. Brand Essence & Aesthetic Direction
* **Brand Name:** Enterplan
* **Visual Metaphor:** The logo depicts a clean, geometric architectural doorway/portal (`#1C2434`) with a vibrant electric-blue focal point/handle (`#1A4BE6`) set against a crisp off-white canvas (`#F8F9FA`).
* **Design Philosophy:** Minimalist, architectural, structured, high-precision, and trustworthy.
* **UI Archetype:** Clean SaaS / Modern Workspace / Architectural Grid. Generous whitespace, sharp-yet-approachable borders, subtle elevation, and high-contrast typography.

---

## 2. Color Palette & Design Tokens

### 2.1 Core Brand Colors (Extracted from Logo)
| Token Name | Hex Code | RGB | Usage |
| :--- | :--- | :--- | :--- |
| `--color-brand-navy` | `#1C2434` | `rgb(28, 36, 52)` | Primary structural color, headings, primary dark surfaces, logo outline, high-contrast text. |
| `--color-brand-blue` | `#1A4BE6` | `rgb(26, 75, 230)` | Primary action color (CTAs), active states, focus rings, key highlights (the logo's blue dot). |
| `--color-brand-blue-hover` | `#143BB8` | `rgb(20, 59, 184)` | Hover state for primary blue buttons and interactive links. |
| `--color-brand-blue-light` | `#EEF3FF` | `rgb(238, 243, 255)` | Subtle backgrounds for active sidebar items, badges, and selected states. |

### 2.2 Neutral & Surface Colors (Light Mode — Default)
| Token Name | Hex Code | RGB | Usage |
| :--- | :--- | :--- | :--- |
| `--bg-canvas` | `#F8F9FA` | `rgb(248, 249, 250)` | Main application background (matches logo background). |
| `--bg-surface` | `#FFFFFF` | `rgb(255, 255, 255)` | Cards, modals, dropdowns, top navigation bar, and input fields. |
| `--bg-surface-subtle` | `#F1F3F6` | `rgb(241, 243, 246)` | Secondary panels, table headers, disabled inputs, hover backgrounds. |
| `--border-default` | `#E2E6ED` | `rgb(226, 230, 237)` | Primary 1px structural borders for cards, dividers, and inputs. |
| `--border-strong` | `#CBD2DF` | `rgb(203, 210, 223)` | Hover borders and active input outlines. |

### 2.3 Typography Colors
| Token Name | Hex Code | Usage |
| :--- | :--- | :--- |
| `--text-primary` | `#1C2434` | Main headings, primary body copy, active labels. |
| `--text-secondary` | `#525E75` | Subtitles, descriptions, table data, secondary navigation. |
| `--text-muted` | `#8792A8` | Placeholders, timestamps, captions, disabled text. |
| `--text-on-accent` | `#FFFFFF` | Text placed on `#1A4BE6` or `#1C2434` backgrounds. |

### 2.4 Semantic & Status Colors
| Token Name | Hex Code | Light Tint (Bg) | Usage |
| :--- | :--- | :--- | :--- |
| `--color-success` | `#10B981` | `#ECFDF5` | Completed tasks, positive metrics, active status. |
| `--color-warning` | `#F59E0B` | `#FFFBEB` | Pending approvals, alerts, attention required. |
| `--color-danger` | `#EF4444` | `#FEF2F2` | Destructive actions, errors, overdue items. |
| `--color-info` | `#1A4BE6` | `#EEF3FF` | Informational banners, system tips (aligned with brand blue). |

### 2.5 Dark Mode Tokens (Optional / Theme Toggle)
| Token Name | Hex Code | Usage |
| :--- | :--- | :--- |
| `--dark-bg-canvas` | `#0F141E` | Deep architectural navy-black background. |
| `--dark-bg-surface` | `#171E2C` | Elevated cards and sidebars in dark mode. |
| `--dark-border` | `#263044` | Subtle borders in dark mode. |
| `--dark-text-primary` | `#F8F9FA` | Primary crisp off-white text. |
| `--dark-text-secondary` | `#9BA6BC` | Muted cool-gray text. |
| `--dark-brand-blue` | `#3B6BFF` | Slightly brightened electric blue for dark-mode accessibility. |

---

## 3. CSS Variables & Tailwind Configuration

Claude Code should inject these variables into the root stylesheet (`globals.css` / `index.css`) and map them inside `tailwind.config.js` / `tailwind.config.ts`.

### 3.1 `globals.css` Snippet
```css
:root {
  /* Brand Colors */
  --color-brand-navy: #1C2434;
  --color-brand-blue: #1A4BE6;
  --color-brand-blue-hover: #143BB8;
  --color-brand-blue-light: #EEF3FF;

  /* Surfaces */
  --bg-canvas: #F8F9FA;
  --bg-surface: #FFFFFF;
  --bg-surface-subtle: #F1F3F6;

  /* Borders */
  --border-default: #E2E6ED;
  --border-strong: #CBD2DF;

  /* Text */
  --text-primary: #1C2434;
  --text-secondary: #525E75;
  --text-muted: #8792A8;
  --text-on-accent: #FFFFFF;

  /* Status */
  --color-success: #10B981;
  --color-warning: #F59E0B;
  --color-danger: #EF4444;

  /* Geometry & Elevation */
  --radius-sm: 6px;
  --radius-md: 8px;
  --radius-lg: 12px;
  --shadow-sm: 0 1px 2px 0 rgba(28, 36, 52, 0.04);
  --shadow-md: 0 4px 12px -2px rgba(28, 36, 52, 0.06);
}
```

---

## 4. Typography System

The typography reflects the clean, geometric, slightly condensed grotesque style of the **Enterplan** wordmark.

* **Primary Latin Font:** `Plus Jakarta Sans` or `Inter` (Clean geometric sans-serif).
* **Primary Arabic Font (if RTL/Bilingual):** `IBM Plex Sans Arabic` or `Cairo` (Matches the geometric precision of the logo).
* **Monospace Font (Data/Code/IDs):** `JetBrains Mono`.

### Type Scale
* **Display / Page Title (`h1`):** `28px` (`1.75rem`) | Weight: `700` | Line-height: `1.2` | Tracking: `-0.02em` | Color: `#1C2434`
* **Section Heading (`h2`):** `20px` (`1.25rem`) | Weight: `600` | Line-height: `1.3` | Tracking: `-0.01em` | Color: `#1C2434`
* **Card Title (`h3`):** `16px` (`1rem`) | Weight: `600` | Line-height: `1.4` | Color: `#1C2434`
* **Body Regular:** `14px` (`0.875rem`) | Weight: `400` | Line-height: `1.5` | Color: `#1C2434` or `#525E75`
* **Small / Metadata:** `12px` (`0.75rem`) | Weight: `500` | Line-height: `1.4` | Color: `#8792A8`

---

## 5. Logo Usage & SVG Asset Guidelines

1. **Primary Logo Placement:** Top-left (LTR) or Top-right (RTL) of the main sidebar or navbar.
2. **Minimum Clear Space:** Maintain padding around the logo equal to at least the width of the doorway pillar (`~12px–16px`).
3. **Favicon & App Icon:** Use **only the doorway icon** (the `#1C2434` architectural frame with the `#1A4BE6` dot) without the wordmark for favicons, collapsed sidebars, and mobile app icons.
4. **Background Compatibility:**
   * On `#F8F9FA` or `#FFFFFF`: Use the original dark navy (`#1C2434`) + electric blue (`#1A4BE6`) logo.
   * On `#1C2434` (Dark Sidebar/Footer): Invert the doorway frame and wordmark to `#FFFFFF`, while keeping the focal dot `#1A4BE6` (or `#3B6BFF`).

---

## 6. UI Component Specifications (Implementation Rules)

### 6.1 Buttons
* **Primary Button:**
  * Background: `#1A4BE6` (`hover: #143BB8`)
  * Text: `#FFFFFF`, Font-weight `600`, `14px`
  * Border-radius: `8px` (`rounded-lg`)
  * Padding: `10px 18px`
  * Focus Ring: `0 0 0 3px rgba(26, 75, 230, 0.25)`
* **Secondary / Structural Button:**
  * Background: `#FFFFFF` (`hover: #F1F3F6`)
  * Border: `1px solid #E2E6ED` (`hover: #CBD2DF`)
  * Text: `#1C2434`, Font-weight `600`
  * Border-radius: `8px`
* **Dark Accent Button (Architectural CTA):**
  * Background: `#1C2434` (`hover: #2A354B`)
  * Text: `#FFFFFF`

### 6.2 Cards & Containers
* Background: `#FFFFFF`
* Border: `1px solid #E2E6ED` (Sharp architectural framing—never rely solely on heavy drop shadows).
* Border-radius: `12px` (`rounded-xl`)
* Shadow: `0 1px 2px rgba(28, 36, 52, 0.04)`
* Internal Padding: `20px` to `24px`

### 6.3 Navigation & Sidebar
* **Sidebar Background:** `#FFFFFF` with a `1px solid #E2E6ED` right/left border (or `#1C2434` dark architectural sidebar if high-contrast navigation is preferred).
* **Active Nav Item:**
  * Background: `#EEF3FF`
  * Text & Icon: `#1A4BE6` (Font-weight `600`)
  * Indicator: A `3px` solid `#1A4BE6` accent bar or dot (echoing the logo's blue circle).
* **Inactive Nav Item:**
  * Text & Icon: `#525E75` (`hover:bg-[#F1F3F6] hover:text-[#1C2434]`)

### 6.4 Form Inputs & Controls
* Background: `#FFFFFF`
* Border: `1px solid #E2E6ED`
* Border-radius: `8px`
* Height: `40px`
* Placeholder Color: `#8792A8`
* Focus State: Border changes to `#1A4BE6` with subtle outer glow `box-shadow: 0 0 0 3px #EEF3FF`.

### 6.5 Badges & Status Pills
* Shape: `6px` rounded rectangle (`rounded-md`) or pill (`rounded-full`) with `1px` subtle border.
* Font: `12px`, `600` weight.
* Example (Brand Accent Badge): Background `#EEF3FF`, Text `#1A4BE6`, Border `#D6E2FF`.

---

## 7. Execution Checklist for Claude Code

When applying this brand identity across the codebase, execute the following steps in order:
1. **Audit & Replace Colors:** Search the codebase for old hex codes, generic Tailwind blue/gray classes (e.g., `bg-blue-600`, `text-gray-900`), and replace them with the **Enterplan** tokens (`#1C2434`, `#1A4BE6`, `#F8F9FA`, `#E2E6ED`).
2. **Update Config & CSS:** Add the CSS custom properties from Section 3.1 to the global stylesheet and extend the Tailwind theme configuration.
3. **Typography Setup:** Import `Plus Jakarta Sans` (and `IBM Plex Sans Arabic` if Arabic UI exists) and set it as the default sans font family.
4. **Logo Integration:** Replace existing brand logos/placeholders with the **Enterplan** logo (`logo-enterplan.jpeg` or a clean vectorized SVG version matching the doorway + blue dot geometry).
5. **Component Harmonization:** Update buttons, cards, sidebars, inputs, and modals to use `1px solid #E2E6ED` borders, `8px–12px` border radii, and `#1A4BE6` primary interactive states.
6. **Verify Contrast & Accessibility:** Ensure all text on `#FFFFFF` and `#F8F9FA` uses `#1C2434` or `#525E75` for WCAG AA/AAA compliance.