import { DefaultTheme, configureFonts, MD3LightTheme } from 'react-native-paper'; // Import MD3LightTheme for better defaults

// Optional: Define custom fonts if needed (example)
// const fontConfig = { ... };

// Define base colors inspired by your provided palette
const baseColors = {
  // Primary & Accent
  primary: '#0C0950',     // blue-600 (Our target blue)
  accent: '#0EA5E9',      // sky-500 (Consider using secondary/tertiary in MD3)

  // Backgrounds
  background: '#F8FAFC',  // slate-50
  surface: '#FFFFFF',     // white
  surfaceVariant: '#F1F5F9', // slate-100

  // Text
  text: '#1E293B',         // slate-800 (Maps to onSurface, onBackground)
  textSecondary: '#64748B',// slate-500 (Often maps to onSurfaceVariant)
  placeholder: '#94A3B8', // slate-400

  // States & Feedback
  error: '#EF4444',       // red-500
  success: '#10B981',     // emerald-500
  warning: '#F59E0B',     // amber-500
  disabled: '#CBD5E1',    // slate-300

  // Borders & Outlines
  border: '#E2E8F0',      // slate-200 (Maps to outline)

  // --- Specific overrides for Appbar/BottomNav ---
  appBarBackground: '#2563EB', // Explicit blue for Appbar
  bottomNavBackground: '#2563EB', // Explicit blue for Bottom Nav

  // Define contrasting text/icon colors for the blue backgrounds
  onPrimary: '#FFFFFF', // Text/icons on primary blue
};

export const theme = {
  ...MD3LightTheme, // Start with MD3 light theme defaults for better role coverage
  // fonts: configureFonts(fontConfig), // Uncomment if using custom fonts
  roundness: 8,
  colors: {
    ...MD3LightTheme.colors, // Include MD3 default colors

    // --- Map our base colors to MD3 roles ---
    primary: baseColors.primary,
    onPrimary: baseColors.onPrimary, // White text on primary blue

    // You might want to define primaryContainer and onPrimaryContainer if used elsewhere
    // primaryContainer: '#DBEAFE', // Example: light blue (blue-100)
    // onPrimaryContainer: '#1E40AF', // Example: dark blue text (blue-800)

    // Using accent for secondary (Adjust if you have a specific secondary color)
    secondary: baseColors.accent,
    onSecondary: '#FFFFFF', // Assuming white text on sky blue works
    // secondaryContainer: '#...',
    // onSecondaryContainer: '#...',

    // Backgrounds
    background: baseColors.background,
    onBackground: baseColors.text, // Text on main background
    surface: baseColors.surface,
    onSurface: baseColors.text, // Text on card/dialog backgrounds
    surfaceVariant: baseColors.surfaceVariant,
    onSurfaceVariant: baseColors.textSecondary, // Often for secondary text, inactive elements

    // Error
    error: baseColors.error,
    onError: '#FFFFFF', // White text on error red
    errorContainer: '#FEE2E2', // red-100
    onErrorContainer: '#DC2626', // red-600

    // Borders / Outlines
    outline: baseColors.border,
    outlineVariant: baseColors.disabled, // Often used for dividers

    // --- Overrides for component backgrounds ---

    // For Appbar: MD3 Appbar often uses surface, surfaceContainerHigh or primary.
    // Let's explicitly set a relevant container color to our blue.
    // surfaceContainerHigh is a common choice for elevated surfaces like Appbar.
    // Alternatively, if Appbar uses `primary`, setting `colors.primary` is enough.
    // Let's try overriding a surface container role first.
    surfaceContainerHigh: baseColors.appBarBackground, // Set Appbar background to blue
    // We need text/icons on this blue background to be white
    onSurfaceContainerHigh: baseColors.onPrimary,

    // For BottomNavigation: MD3 BottomNav often uses surfaceContainer.
    surfaceContainer: baseColors.bottomNavBackground, // Set BottomNav background to blue
    // We need text/icons on this blue background to be white
    onSurfaceContainer: baseColors.onPrimary,

    // Ensure other colors from your original definition are available if needed
    placeholder: baseColors.placeholder, // Paper might use onSurfaceVariant or custom logic
    disabled: baseColors.disabled, // Paper uses this role
    text: baseColors.text, // Make primary text directly available
    textSecondary: baseColors.textSecondary, // Make secondary text available
    border: baseColors.border, // Make border available
    success: baseColors.success, // Make success available
    warning: baseColors.warning, // Make warning available

    // Note: 'accent' is deprecated in MD3. Map it to 'secondary' or 'tertiary' if needed.
    // accent: baseColors.accent,
  },
  // You can add other theme properties like animation scale, etc.
};

// --- Status Colors ---
// Define colors for each status string used in the projectStatusMap
// Use colors defined in the main theme for consistency
export const statusColors: Record<string, string> = {
  'Pending': theme.colors.warning,     // Amber/Yellow
  'Approved': theme.colors.success,    // Primary Green
  'In Progress': theme.colors.primary, // Blue (Uses the theme's primary blue)
  'On Hold': '#78716C',                // stone-500
  'Cancelled': theme.colors.error,     // Red
  'Completed': theme.colors.success,   // Green
  'Review': theme.colors.secondary,    // Sky Blue (Mapped from accent)
  'Unknown': theme.colors.placeholder, // Grey
  // Add ALL other statuses from your projectStatusMap here
};

// Type definition for the extended theme (optional but recommended for TypeScript)
export type AppTheme = typeof theme;