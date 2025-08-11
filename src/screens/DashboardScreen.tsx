import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
    StyleSheet,
    View,
    ScrollView,
    TouchableOpacity,
    FlatList,
    RefreshControl,
    Alert,
    Dimensions,
    Platform,
    StatusBar,
} from 'react-native';
import {
    Text,
    Appbar,
    Surface,
    Searchbar,
    Chip,
    Badge,
    Button,
    ActivityIndicator,
} from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { StackNavigationProp } from '@react-navigation/stack';
import * as SecureStore from 'expo-secure-store';
import { API_ENDPOINTS } from '../../services/api-service'; // Ensure this path is correct for your project
import { RootStackParamList } from '../types/navigation'; // Ensure this path is correct for your project

// --- NEW: Import LottieView and LinearGradient ---
import LottieView from 'lottie-react-native';
import { LinearGradient } from 'expo-linear-gradient';

// --- Color Palette Constants ---
const COLOR_APPBAR_BG = '#0C0950';
const COLOR_PRIMARY_ACTION = '#161179'; // Used for main tap card, selected chips, badge
const COLOR_SECONDARY_ACCENT = '#261FB3'; // Used for Assets card icon, list item chevron
const COLOR_BACKGROUND = '#dce0e0'; // Background color of the screen (light gray/blue)
const COLOR_SURFACE = '#FFFFFF'; // Color for cards, searchbar, chips etc.
const COLOR_TEXT_PRIMARY = '#333333'; // Main text color
const COLOR_TEXT_SECONDARY = '#666666'; // Less important text, section titles?
const COLOR_TEXT_PLACEHOLDER = '#888888'; // Placeholder text, some icon colors, detail labels
const COLOR_TEXT_ON_DARK = '#FFFFFF'; // Text on dark backgrounds (appbar, primary card)
const COLOR_BORDER = '#DDDDDD'; // Border color for cards etc.
const COLOR_ERROR = '#D32F2F'; // Red for errors
const COLOR_SUCCESS = '#388E3C'; // Green for success (e.g., completed status)
const COLOR_WARNING = '#FFA000'; // Orange/Amber for warnings (e.g., on hold status)
const COLOR_INFO = '#1976D2'; // Blue for info (e.g., ongoing status)
const COLOR_ASSIGNED = '#4CAF50'; // Using a distinct shade of green/blue for Assigned

// --- Constants ---
const TOKEN_KEY = 'authToken';
const BACKGROUND_ANIMATION_HEIGHT = 200; // Increased height slightly
// ADDED padding to ensure content scrolls above animation, adjusted based on animation height
const SCROLL_VIEW_BOTTOM_PADDING = BACKGROUND_ANIMATION_HEIGHT + (Platform.OS === 'ios' ? 40 : 20); // Add some extra space

const COMPLETED_PROJECT_STATUS_CODE = 20; // Status code for 'Asset' (Completed)

// --- Type Definitions ---

type DashboardScreenNavigationProp = StackNavigationProp<
    RootStackParamList,
    'Dashboard'
>;

interface DashboardScreenProps {
    navigation: DashboardScreenNavigationProp;
}

interface DashboardStats {
    TotalProjectCount?: string; // API returns string
    IncompleteApplication?: string; // Assuming this field exists based on response sample
    ProjectAssigned?: string; // ADDED: From API response sample
    OngoingProjectCount?: string; // API returns string
    TotalAsset?: string; // API returns string (completed projects)
    TotalAmount?: number | string; // API might return number or string - parsed as number
    TotalDepartments?: number; // Assuming number based on sample
    TotalProjectNodal?: number; // Assuming number based on sample
    TotalAgency?: number; // Assuming number based on sample
    DropProjectCount?: string; // Expecting string from API for 'On Hold' - parsed as number
}

interface DashboardApiResponse {
    status: number;
    message: string;
    data?: DashboardStats[]; // Data is expected to be an array containing the stats object
}

interface Project {
    projectID: number;
    projectDistrictID: number; // Added based on typical project data
    projectName: string | null;
    scheme?: string | null;
    projectAmount: number | null;
    natureofWork: string | null;
    projectDescription: string | null;
    projectStartDate: string | null;
    projectEndDate: string | null; // Actual end date (might be null for incomplete)
    projectExpectedCompletionDate: string | null; // Expected date
    projectStatus: number; // Number for status code (5, 10, 15, 20 etc.)
    ImplementAgencyID: number;
    ImplementAgencyName: string | null; // UPDATED: Using ImplementAgencyName
    locationData?: Array<{ // Assuming this structure based on project details
        projectLocationId: number;
        projectLocation: string;
        latitude: string;
        longitude: string;
    }>;
}

// --- NEW Type Definition for Status API Response ---
interface ProjectStatusOption {
    StatusCode: number;
    StatusName: string;
}

interface ProjectStatusApiResponse {
    status: number;
    message: string;
    data?: ProjectStatusOption[];
}

// --- Status Mapping & Colors ---

// Consistent fallback map for status codes -> names (used for display and filtering logic)
const fallbackStatusCodeToName: { [key: number]: string } = {
    5: 'Assigned',
    10: 'Ongoing',
    15: 'Hold',
    20: 'Completed', // Map 20 to 'Completed' for internal logic/display
    // Add any other known codes here
};

// Display colors based on status name strings
const statusNameToDisplayColor: { [key: string]: string } = {
    'Assigned': COLOR_ASSIGNED, // Using distinct assigned color
    'Ongoing': COLOR_INFO,
    'Hold': COLOR_WARNING,
    'Completed': COLOR_SUCCESS, // Color for Completed status
    'Asset': COLOR_SUCCESS, // Also map 'Asset' if API uses it for 20
    'Unknown': COLOR_TEXT_SECONDARY, // Fallback color
};


// --- Component Definition ---
const DashboardScreen: React.FC<DashboardScreenProps> = ({ navigation }) => {
    // State variables...
    const [searchQuery, setSearchQuery] = useState<string>('');
    // Filter now stores the StatusName string
    const [selectedFilter, setSelectedFilter] = useState<string | null>(null);
    const [refreshing, setRefreshing] = useState<boolean>(false);
    const [showDetailedDashboard, setShowDetailedDashboard] = useState<boolean>(false);

    // Stats State
    const [isLoadingStats, setIsLoadingStats] = useState<boolean>(true);
    const [statsError, setStatsError] = useState<string | null>(null);
    const [totalProjectCount, setTotalProjectCount] = useState<number | null>(null);
    const [projectAssignedCount, setProjectAssignedCount] = useState<number | null>(null); // State for ProjectAssigned
    const [ongoingProjectCount, setOngoingProjectCount] = useState<number | null>(null);
    const [totalAssetCount, setTotalAssetCount] = useState<number | null>(null); // Completed projects
    const [totalAmount, setTotalAmount] = useState<number | null>(null);
    const [projectOnHoldCount, setProjectOnHoldCount] = useState<number | null>(null); // From DropProjectCount

    // Projects List State
    // allProjects: Stores ALL projects fetched from API (including completed)
    const [allProjects, setAllProjects] = useState<Project[]>([]);
    // projects: Stores ACTIVE projects (excluding completed) for the default list view and chip counts
    const [projects, setProjects] = useState<Project[]>([]);
    const [isLoadingProjects, setIsLoadingProjects] = useState<boolean>(true);
    const [projectsError, setProjectsError] = useState<string | null>(null);

    // --- State for Status Options (fetched from /api/get-status-by-project-life-cycle) ---
    const [statusOptions, setStatusOptions] = useState<ProjectStatusOption[]>([]);
    const [isLoadingStatus, setIsLoadingStatus] = useState<boolean>(true);
    const [statusError, setStatusError] = useState<string | null>(null);


    // --- Authentication & Navigation (handleLogout) ---
    const handleLogout = useCallback(async () => {
        console.log("DashboardScreen: Logging out...");
        // Reset all relevant states on logout
        setSearchQuery('');
        setSelectedFilter(null);
        setRefreshing(false);
        setShowDetailedDashboard(false);

        // Clear data states visually before navigation/async cleanup
        setIsLoadingStats(true); // Indicate state clearing/transition
        setStatsError(null);
        setTotalProjectCount(null);
        setProjectAssignedCount(null);
        setOngoingProjectCount(null);
        setTotalAssetCount(null);
        setTotalAmount(null);
        setProjectOnHoldCount(null);

        setAllProjects([]); // Clear all projects
        setProjects([]); // Clear active projects
        setIsLoadingProjects(true); // Indicate state clearing/transition
        setProjectsError(null);

        // --- NEW: Reset status states ---
        setStatusOptions([]);
        setIsLoadingStatus(true); // Indicate state clearing/transition
        setStatusError(null);

        try {
            await SecureStore.deleteItemAsync(TOKEN_KEY);
            console.log("DashboardScreen: Auth token deleted.");
        }
        catch (error) {
            console.error("DashboardScreen: Error deleting token:", error);
             Alert.alert("Logout Failed", "Could not clear local session data. Please try again.", [{ text: "OK" }]);
        }
        finally {
            // Ensure loading is off after state reset, before navigation
            setIsLoadingStats(false);
            setIsLoadingProjects(false);
            setIsLoadingStatus(false);

            navigation.reset({ index: 0, routes: [{ name: 'Login' }] });
            console.log("DashboardScreen: Navigation reset to Login screen.");
        }
    }, [navigation]);

    // --- Data Fetching (fetchDashboardData - from /api/dashboard) ---
    const fetchDashboardData = useCallback(async () => {
        setIsLoadingStats(true);
        setStatsError(null);
        // Reset states before fetch
        setTotalProjectCount(null);
        setProjectAssignedCount(null);
        setOngoingProjectCount(null);
        setTotalAssetCount(null);
        setTotalAmount(null);
        setProjectOnHoldCount(null);

        console.log("DashboardScreen: Fetching dashboard stats from", API_ENDPOINTS.DASHBOARD.OVERVIEW);
        let token: string | null = null;
        try {
            token = await SecureStore.getItemAsync(TOKEN_KEY);
            if (!token) { setStatsError("Auth token not found. Log in again."); handleLogout(); return; }
            const response = await fetch(API_ENDPOINTS.DASHBOARD.OVERVIEW , {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json', 'Accept': 'application/json', },
                body: JSON.stringify({}),
            });

            if (response.status === 401 || response.status === 403) { setStatsError(`Authentication failed (${response.status}). Log in again.`); handleLogout(); return; }
            if (!response.ok) { let msg = `Overview fetch failed (HTTP ${response.status}).`; try { const err = await response.json(); msg = err?.message || msg; } catch (e) { /* ignore */ } throw new Error(msg); }

            const result: DashboardApiResponse = await response.json();

            if (result.status === 0 && Array.isArray(result.data) && result.data.length > 0) {
                const stats: DashboardStats = result.data[0];

                // Parse counts, defaulting to 0 if value is null/undefined/invalid
                const total = parseInt(stats?.TotalProjectCount ?? '0', 10);
                const assigned = parseInt(stats?.ProjectAssigned ?? '0', 10); // Parse ProjectAssigned
                const ongoing = parseInt(stats?.OngoingProjectCount ?? '0', 10);
                const assets = parseInt(stats?.TotalAsset ?? '0', 10);
                const onHold = parseInt(stats?.DropProjectCount ?? '0', 10);
                const amount = typeof stats?.TotalAmount === 'number' ? stats.TotalAmount : parseInt(stats?.TotalAmount ?? '0', 10);

                setTotalProjectCount(isNaN(total) ? 0 : total);
                setProjectAssignedCount(isNaN(assigned) ? 0 : assigned); // Set new state
                setOngoingProjectCount(isNaN(ongoing) ? 0 : ongoing);
                setTotalAssetCount(isNaN(assets) ? 0 : assets);
                setProjectOnHoldCount(isNaN(onHold) ? 0 : onHold);
                setTotalAmount(isNaN(amount) ? 0 : amount);

                console.log("DashboardScreen: Fetched dashboard stats successfully.", {
                    total: total, assigned: assigned, // Log actual parsed values
                    ongoing: ongoing, assets: assets, onHold: onHold, amount: amount,
                });
            } else if (result.status === 0) {
                 console.warn("Overview API status 0 but data empty/wrong structure.", result);
                 setTotalProjectCount(0); setProjectAssignedCount(0); setOngoingProjectCount(0); setTotalAssetCount(0); setProjectOnHoldCount(0); setTotalAmount(0);
                 // Set a message indicating no data rather than a hard error if status is 0
                 setStatsError("No overview data available.");
            } else {
                 throw new Error(result.message || `API error fetching overview (Status: ${result.status}).`);
            }
        } catch (error: any) {
            console.error("Fetch dashboard data error:", error);
            // Keep the check for token errors, but don't rely on statsError in dependency array
            if (!statsError || (!statsError.toLowerCase().includes("token") && !statsError.toLowerCase().includes("session") && !statsError.toLowerCase().includes("auth"))) {
                 setStatsError(error instanceof Error ? error.message : 'Unknown overview error.');
            }
            setTotalProjectCount(null); setProjectAssignedCount(null); setOngoingProjectCount(null); setTotalAssetCount(null); setTotalAmount(null); setProjectOnHoldCount(null);
        } finally {
            setIsLoadingStats(false);
        }
    }, [handleLogout]); // REMOVED statsError from dependencies


    // --- Data Fetching (fetchStatusOptions - from /api/get-status-by-project-life-cycle) ---
    const fetchStatusOptions = useCallback(async () => {
        setIsLoadingStatus(true); setStatusError(null); setStatusOptions([]);
        console.log("DashboardScreen: Fetching status options from", API_ENDPOINTS.PROJECT.STATUS_OPTIONS);
        let token: string | null = null;
        try {
             token = await SecureStore.getItemAsync(TOKEN_KEY);
            if (!token) { setStatusError("Auth token not found for status filters. Log in again."); handleLogout(); return; }
             const response = await fetch(API_ENDPOINTS.PROJECT.STATUS_OPTIONS, {
                 method: 'POST',
                 headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json', 'Accept': 'application/json', },
                 body: JSON.stringify({}),
             });
            if (response.status === 401 || response.status === 403) { setStatusError(`Authentication failed (${response.status}) for status filters. Log in again.`); handleLogout(); return; }
             if (!response.ok) { let msg = `Status options fetch failed (HTTP ${response.status}).`; try { const err = await response.json(); msg = err?.message || msg; } catch (e) {} throw new Error(msg); }

             const result: ProjectStatusApiResponse = await response.json();

             if (result.status === 0 && Array.isArray(result.data)) {
                 // Filter out the 'Completed' status (status code 20) from the CHIPS list and trim names
                 const activeStatusOptions = result.data
                     .filter(option => option.StatusCode !== COMPLETED_PROJECT_STATUS_CODE)
                     .map(option => ({ ...option, StatusName: option.StatusName.trim() }))
                     .sort((a, b) => a.StatusName.localeCompare(b.StatusName)); // Sort alphabetically

                 setStatusOptions(activeStatusOptions);
                 console.log(`Fetched ${result.data.length} total status options, showing ${activeStatusOptions.length} as filter chips (excluding status ${COMPLETED_PROJECT_STATUS_CODE}).`);
             } else if (result.status === 0) {
                 setStatusOptions([]);
                 console.log("Fetched status options: Status 0, but no data or empty array returned.");
                 setStatusError("Status options not available."); // Set a message indicating no data if status is 0
             }
             else {
                 throw new Error(result.message || `API error fetching status options (Status: ${result.status}).`);
             }
        } catch (error: any) {
             console.error("Fetch status options error:", error);
             // Keep the check for token errors, but don't rely on statusError in dependency array
             if (!statusError || (!statusError.toLowerCase().includes("token") && !statusError.toLowerCase().includes("session") && !statusError.toLowerCase().includes("auth"))) {
                 setStatusError(error instanceof Error ? error.message : 'Unknown status error.');
             }
             setStatusOptions([]);
        } finally {
             setIsLoadingStatus(false);
        }
    }, [handleLogout]); // REMOVED statusError from dependencies

    // --- Data Fetching (fetchProjects - from /api/project/by-user, populates allProjects and projects) ---
    const fetchProjects = useCallback(async () => {
        setIsLoadingProjects(true); setProjectsError(null); setAllProjects([]); setProjects([]); // Clear both lists
        console.log("DashboardScreen: Fetching projects from", API_ENDPOINTS.PROJECT.BY_USER);
        let token: string | null = null;
        try {
            token = await SecureStore.getItemAsync(TOKEN_KEY);
            if (!token) { setProjectsError("Auth token not found for projects. Log in again."); handleLogout(); return; }
            const response = await fetch(API_ENDPOINTS.PROJECT.BY_USER , {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json', 'Accept': 'application/json', },
                 body: JSON.stringify({}),
            });

            if (response.status === 401 || response.status === 403) { setProjectsError(`Authentication failed (${response.status}) for projects. Log in again.`); handleLogout(); return; }
            if (!response.ok) { let msg = `Projects fetch failed (HTTP ${response.status}).`; try { const err = await response.json(); msg = err?.message || msg; } catch (e) {} throw new Error(msg); }

            const result = await response.json();

            if (result.status === 0 && Array.isArray(result.data)) {
                // Store ALL fetched projects (ensure they match Project interface shape)
                const fetchedProjects: Project[] = result.data
                     .filter((p: unknown): p is Project => p != null && typeof p === 'object' && 'projectID' in p && 'ImplementAgencyName' in p);

                setAllProjects(fetchedProjects);
                console.log(`Fetched ${fetchedProjects.length} total projects.`);

                // Set 'projects' state to only the active projects for the default list view
                const activeProjects = fetchedProjects.filter(p => p.projectStatus !== COMPLETED_PROJECT_STATUS_CODE);
                setProjects(activeProjects);
                console.log(`Showing ${activeProjects.length} active projects (excluding status ${COMPLETED_PROJECT_STATUS_CODE}) in default list.`);

            } else if (result.status === 0) {
                 setAllProjects([]);
                 setProjects([]);
                 console.log("Fetched projects: Status 0, but no data or empty array returned.");
                 // Set a message indicating no data rather than a hard error if status is 0
                 setProjectsError("No active projects assigned to your account."); // Message for no active projects
            } else {
                 throw new Error(result.message || `API error fetching projects (Status: ${result.status}).`);
            }
        } catch (error: any) {
            console.error("Fetch projects error:", error);
             // Keep the check for token errors, but don't rely on projectsError in dependency array
             if (!projectsError || (!projectsError.toLowerCase().includes("token") && !projectsError.toLowerCase().includes("session") && !projectsError.toLowerCase().includes("auth"))) {
                 setProjectsError(error instanceof Error ? error.message : 'Unknown projects error.');
             }
             setAllProjects([]); // Clear lists on error
             setProjects([]);
        } finally {
            setIsLoadingProjects(false);
        }
    }, [handleLogout]); // REMOVED projectsError from dependencies

    // --- Data Fetching (Combined fetchData) ---
    const fetchData = useCallback(async () => {
        console.log("DashboardScreen: fetchData triggered.");
        // Clear errors at the start of fetching everything
        setStatsError(null);
        setProjectsError(null);
        setStatusError(null);
        // Keep loading states true until allsettled completes
        setIsLoadingStats(true);
        setIsLoadingProjects(true);
        setIsLoadingStatus(true);

        // Use Promise.allSettled to allow all fetches to attempt completion
        const results = await Promise.allSettled([
            fetchDashboardData().catch(e => console.error("fetchDashboardData failed:", e)),
            fetchProjects().catch(e => console.error("fetchProjects failed:", e)),
            fetchStatusOptions().catch(e => console.error("fetchStatusOptions failed:", e)),
        ]);

         // Note: Individual fetch functions already handle setting their own specific
         // loading and error states within their finally/catch blocks.
         // The isLoading states here are primarily for showing a global spinner if needed,
         // but the individual states are better for targeted feedback.
         // Let the individual fetch functions manage their own loading/error final state.
         // We can add a check here if needed, but it's often cleaner to manage state locally within fetches.
         // For example, you could check results array if you needed a combined error state.
         // As is, the individual error states work fine.

        console.log("DashboardScreen: fetchData completed.", results);

        // Note: Individual fetch functions set their *own* final loading state.
        // No need to set global loading state to false here if they manage it.
        // If you *wanted* a global spinner while ANY fetch is active, you'd need
        // to manage a separate `isLoading` state that is true if any of the
        // individual `isLoadingX` states are true.
        // For now, rely on individual indicators.
    }, [fetchDashboardData, fetchProjects, fetchStatusOptions]); // Dependencies on the fetch functions

    // --- Effects (useEffect) ---
    useEffect(() => {
        console.log("Mount effect: calling fetchData.");
        fetchData();
        // Cleanup function potentially needed if fetchData could return a cleanup
        // or if we attached listeners here. None needed for these simple fetches.
    }, [fetchData]); // Dependency on fetchData - correct

    // Effect to refetch data when screen comes into focus
    useEffect(() => {
        const unsub = navigation.addListener('focus', () => {
            console.log("Focus effect: calling fetchData.");
            fetchData();
        });
        return unsub;
    }, [navigation, fetchData]); // Dependency array includes navigation and fetchData - correct

    // --- Event Handlers (onRefresh) ---
    const onRefresh = useCallback(async () => {
        console.log("Refresh triggered.");
        setRefreshing(true);
        // Clear data immediately for perceived speed
        setTotalProjectCount(null); setProjectAssignedCount(null); setOngoingProjectCount(null); setTotalAssetCount(null); setTotalAmount(null); setProjectOnHoldCount(null);
        setAllProjects([]); setProjects([]);
        setStatusOptions([]);
        // Errors will be cleared by fetch functions

        await fetchData(); // Re-fetch all data
        setRefreshing(false);
        console.log("Refresh completed.");
    }, [fetchData]); // Dependency on fetchData - correct

    // --- Utility Functions (formatDate, formatCurrency, getProjectStatusString) ---
     const formatDate = (dateString: string | null | undefined): string => {
         if (!dateString) return 'N/A';
         try {
             // Attempt to parse as ISO 8601 first (includes Z or timezone)
             let d = new Date(dateString);
             // If ISO parse failed or resulted in Invalid Date, try replacing space with T
             if (isNaN(d.getTime())) { d = new Date(dateString.replace(' ', 'T')); }
             // If still invalid, log warning and return error string
             if (isNaN(d.getTime())) { console.warn(`Invalid date format encountered: "${dateString}"`); return 'Invalid Date'; }
             return d.toLocaleDateString('en-GB', { year: 'numeric', month: 'short', day: 'numeric' });
         } catch (e) { console.error(`Date format error for "${dateString}":`, e); return 'Format Error'; }
    };
    const formatCurrency = (value: number | null | undefined): string => {
        if (value == null || isNaN(value)) return 'N/A';
        // Ensure value is treated as a number for toLocaleString
        const numValue = typeof value === 'string' ? parseFloat(value) : value;
        if (isNaN(numValue)) return 'N/A';

        try { return numValue.toLocaleString('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0, minimumFractionDigits: 0, }); } catch (e) { console.error("Currency format error:", e); return `₹ ${numValue.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",")}`; }
    };

    // Get status name string from code, using fetched options or fallback
    const getProjectStatusString = useCallback((statusNumber: number): string => {
        // Try finding in fetched options first
        const status = statusOptions.find(opt => opt.StatusCode === statusNumber);
        if (status) return status.StatusName;

        // Fallback to hardcoded map if not found in options
        return fallbackStatusCodeToName[statusNumber] || 'Unknown';
    }, [statusOptions]); // Dependency on statusOptions state - Correct

    // Create a map from StatusName to StatusCode, combining fetched options and fallbacks
    // This map is used for filtering based on the selected filter string
    const statusNameToCodeMap = useMemo(() => {
        const map: { [key: string]: number } = {};
        // Add fetched statuses
        statusOptions.forEach(option => {
            map[option.StatusName] = option.StatusCode;
        });
        // Add fallback statuses if not already present (ensures filtering by code works even if API omits or statusOptions is empty)
        Object.keys(fallbackStatusCodeToName).forEach(codeStr => {
             const code = parseInt(codeStr, 10);
             const name = fallbackStatusCodeToName[code];
             // Only add if the name isn't already mapped to a code from the API list
             if (map[name] === undefined) {
                 map[name] = code;
             } else {
                 // If API has a different code for a fallback name, the API version wins
                 // console.log(`Info: API status "${name}" (${map[name]}) overrides fallback (${code})`);
             }
        });
        console.log("Generated Status Name to Code Map:", map);
        return map;
    }, [statusOptions]); // Depends on statusOptions - Correct

    // --- Filtering Logic (filteredProjects) ---
     const filteredProjects = useMemo(() => {
        console.log(`Filtering projects: query='${searchQuery}', filter='${selectedFilter}'`);

        // Determine the base list to filter:
        // If 'All' is selected (null filter), filter from the 'projects' list (active projects).
        // If a specific status is selected, filter from the 'allProjects' list.
        const projectsToFilter = selectedFilter === null ? projects : allProjects;

        const lowerQuery = searchQuery.toLowerCase().trim();

        return projectsToFilter.filter(project => {
            // Get the values potentially being searched
            const projectNameValue = project.projectName;
            const agencyNameValue = project.ImplementAgencyName;
            const natureOfWorkValue = project.natureofWork; // <-- Get the value
            const schemeValue = project.scheme;

            // Check if project properties exist AND are strings before calling toLowerCase/includes
            const projectNameMatch = typeof projectNameValue === 'string' && projectNameValue.toLowerCase().includes(lowerQuery);
            const agencyNameMatch = typeof agencyNameValue === 'string' && agencyNameValue.toLowerCase().includes(lowerQuery);
            // FIX APPLIED HERE: Check if natureOfWorkValue is a string before calling toLowerCase
            const natureOfWorkMatch = typeof natureOfWorkValue === 'string' && natureOfWorkValue.toLowerCase().includes(lowerQuery);
            const schemeMatch = typeof schemeValue === 'string' && schemeValue.toLowerCase().includes(lowerQuery);

            // projectID is number, convert to string for includes
            const projectIdMatch = project.projectID != null && project.projectID.toString().includes(lowerQuery);

            // A project matches the search query if ANY of the searchable fields match
            const matchesSearch = lowerQuery === '' ||
                                  projectNameMatch ||
                                  projectIdMatch ||
                                  agencyNameMatch ||
                                  natureOfWorkMatch ||
                                  schemeMatch;

            // Filtering logic based on selectedFilter (StatusName string)
            const matchesStatus = selectedFilter === null ||
                                  // Find the StatusCode for the selected StatusName using the map
                                  // Check if the selected filter name exists in the map
                                  (statusNameToCodeMap[selectedFilter] !== undefined &&
                                   project.projectStatus === statusNameToCodeMap[selectedFilter]);

            // A project matches if it matches the search query AND the status filter.
            // Note: The filtering from `projects` vs `allProjects` already handles the
            // "show only active for 'All'" vs "show specific status from all" logic.
            return matchesSearch && matchesStatus;
        });
     }, [allProjects, projects, searchQuery, selectedFilter, statusNameToCodeMap]); // Dependencies - Correct

    // --- Render Functions (renderProjectItem) ---
    const renderProjectItem = ({ item }: { item: Project }) => {
        const statusString = getProjectStatusString(item.projectStatus);
        const statusColor = statusNameToDisplayColor[statusString] || statusNameToDisplayColor['Unknown'];

        return (
            <TouchableOpacity style={styles.projectListItem} onPress={() => navigation.navigate('WorkOrderDetail', { projectId: item.projectID })} activeOpacity={0.75}>
                <Surface style={styles.projectCard} elevation={1}>
                    <View style={styles.cardContentContainer}>
                        <View style={styles.textContentArea}>
                             {/* <Text style={styles.projectIDLabel}>ID: {item.projectID}</Text> */}
                            <Text style={styles.projectNameText} numberOfLines={2}>{item.projectName || 'Untitled Project'}</Text>
                            <View style={styles.detailRowNew}><MaterialCommunityIcons name="office-building-outline" size={14} color={COLOR_TEXT_PLACEHOLDER} style={styles.detailIcon} /><Text style={styles.detailLabel}>Agency:</Text><Text style={styles.detailValue} numberOfLines={1}>{item.ImplementAgencyName || `ID: ${item.ImplementAgencyID}`}</Text></View>
                            {item.scheme && (<View style={styles.detailRowNew}><MaterialCommunityIcons name="folder-outline" size={14} color={COLOR_TEXT_PLACEHOLDER} style={styles.detailIcon} /><Text style={styles.detailLabel}>Scheme:</Text><Text style={styles.detailValue} numberOfLines={1}>{item.scheme}</Text></View>)}
                            {/* {item.projectAmount != null && item.projectAmount > 0 && (
                                <View style={styles.detailRowNew}>
                                     <MaterialCommunityIcons name="cash-multiple" size={14} color={COLOR_SUCCESS} style={styles.detailIcon} />
                                     <Text style={styles.detailLabel}>Est. Amt:</Text>
                                     <Text style={[styles.detailValue, { color: COLOR_SUCCESS }]} numberOfLines={1}>{formatCurrency(item.projectAmount)}</Text>
                                </View>
                            )} */}
                            <View style={styles.detailRowNew}><MaterialCommunityIcons name="calendar-outline" size={14} color={COLOR_TEXT_PLACEHOLDER} style={styles.detailIcon} /><Text style={styles.detailLabel}>Start Date:</Text><Text style={styles.detailValue}>{formatDate(item.projectStartDate)}</Text></View>
                            <View style={styles.detailRowNew}><MaterialCommunityIcons name="calendar-clock-outline" size={14} color={COLOR_TEXT_PLACEHOLDER} style={styles.detailIcon} /><Text style={styles.detailLabel}>Expected:</Text><Text style={styles.detailValue}>{formatDate(item.projectExpectedCompletionDate)}</Text></View>
                            <View style={styles.detailRowNew}><MaterialCommunityIcons name="list-status" size={14} color={statusColor} style={styles.detailIcon} /><Text style={styles.detailLabel}>Status:</Text><Text style={[styles.detailValue, { color: statusColor, fontWeight: 'bold' }]}>{statusString}</Text></View>
                        </View>
                        <View style={styles.iconPlaceholderArea}>
                             <MaterialCommunityIcons name="chevron-right" size={28} color={COLOR_SECONDARY_ACCENT} />
                        </View>
                    </View>
                </Surface>
            </TouchableOpacity>
        );
    };

    // --- Screen Navigation Logic (goToDetailedDashboard, goBackToSummary) ---
    const goToDetailedDashboard = useCallback((statusName: string | null = null) => {
         // Navigate only if overview stats have loaded without error and there's at least one project
         // Check totalProjectCount from stats API, OR check if there are any projects fetched at all
         const hasProjects = (totalProjectCount ?? 0) > 0 || allProjects.length > 0;

         if (!isLoadingStats && !statsError && hasProjects) {
             console.log(`Navigating to detailed project list${statusName ? ` filtered by ${statusName}` : ''}.`);
             setShowDetailedDashboard(true);
             setSelectedFilter(statusName); // Set the filter
         } else if (!isLoadingStats && (statsError || projectsError)) {
             // Show a combined error message if either stats or projects failed
             Alert.alert("Cannot View Details", `Error loading data:\n${statsError || ''}\n${projectsError || ''}\nPull down to refresh.`, [{ text: "OK" }]);
         } else if (!isLoadingStats && !hasProjects) {
              Alert.alert("No Projects", "There are no assigned projects to display details.", [{ text: "OK" }]);
         } else {
             console.log("Cannot navigate yet: loading data.");
         }
    }, [isLoadingStats, statsError, projectsError, totalProjectCount, allProjects.length, setSelectedFilter]); // Added projectsError and allProjects.length to dependencies

    const goBackToSummary = useCallback(() => {
        console.log("Navigating back to overview.");
        setShowDetailedDashboard(false);
        setSearchQuery('');
        setSelectedFilter(null); // Reset filter
    }, [setSelectedFilter, setSearchQuery]);


    // --- Main Component Render ---
    return (
        <View style={styles.container}>
            <StatusBar backgroundColor={COLOR_APPBAR_BG} barStyle="light-content" />

            {/* Background Animation Container */}
            <View style={styles.backgroundAnimationContainer} pointerEvents="none">
                {/* <LottieView
                    source={require('../../assets/animations/bottom_decor.json')} // Verify this path!
                    autoPlay
                    loop
                    style={styles.lottieAnimation}
                    resizeMode="cover"
                /> */}
                <LinearGradient
                    // MODIFIED: Adjusted colors and locations for a stronger fade at the edges
                    colors={[ COLOR_BACKGROUND + 'FF', COLOR_BACKGROUND + 'FF', 'transparent', 'transparent', COLOR_BACKGROUND + 'FF', COLOR_BACKGROUND + 'FF' ]}
                    locations={[0, 0.1, 0.2, 0.8, 0.9, 1]} // Opaque from 0-10% & 90-100%, fade between 10-20% & 80-90%
                    style={styles.gradientOverlay}
                    start={{ x: 0.5, y: 0 }}
                    end={{ x: 0.5, y: 1 }}
                />
            </View>

            {/* App Bar */}
            <Appbar.Header style={styles.appbar} mode="small" elevated={true}>
                <View style={styles.appbarContent}>
                    {showDetailedDashboard && (<Appbar.BackAction onPress={goBackToSummary} color={COLOR_TEXT_ON_DARK} size={24} style={{marginLeft: -5}} />)}
                    <View style={[styles.appbarTitleContainer, !showDetailedDashboard && styles.appbarTitleContainerNoBack]}>
                        <Text style={styles.appbarTitle}>Dashboard</Text>
                        <Text style={styles.appbarSubtitle}>{showDetailedDashboard ? 'Project List' : 'Overview'}</Text>
                    </View>
                    <View style={styles.appbarActions}><Appbar.Action icon="logout" color={COLOR_TEXT_ON_DARK} onPress={handleLogout} size={24} /></View>
                </View>
            </Appbar.Header>

            {/* Scrollable main content area */}
            <ScrollView
                style={styles.contentArea}
                // ADDED paddingBottom here to ensure content scrolls above fixed bottom element
                contentContainerStyle={[styles.scrollContent, { paddingBottom: SCROLL_VIEW_BOTTOM_PADDING }]}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLOR_PRIMARY_ACTION]} tintColor={COLOR_PRIMARY_ACTION} progressBackgroundColor={COLOR_SURFACE}/>}
                keyboardShouldPersistTaps="handled"
                nestedScrollEnabled={true}
            >
                {/* --- Screen 1: Overview --- */}
                {!showDetailedDashboard && (
                    <View style={styles.screen1Container}>
                         {/* Show global loading ONLY if refreshing is false, otherwise refreshing handles it */}
                        {isLoadingStats && !refreshing && (<View style={styles.centeredMessageContainer}><ActivityIndicator color={COLOR_PRIMARY_ACTION} size="large" /><Text style={styles.loadingText}>Loading Overview...</Text></View>)}
                        {/* Show error if statsError is present */}
                        {!isLoadingStats && statsError && (
                            <Surface style={[styles.messageCard, styles.errorCard]} elevation={1}>
                                <MaterialCommunityIcons name="alert-circle-outline" size={40} color={COLOR_ERROR} />
                                <Text style={styles.errorTextLarge}>{statsError}</Text>
                                {/* Only show retry if the error isn't authentication related */}
                                {!statsError.toLowerCase().includes("token") && !statsError.toLowerCase().includes("session") && !statsError.toLowerCase().includes("401") && !statsError.toLowerCase().includes("403") && (<Button mode="contained" onPress={fetchDashboardData} style={styles.retryButton} buttonColor={COLOR_ERROR} textColor={COLOR_SURFACE} icon="refresh">Retry Overview</Button>)}
                            </Surface>
                        )}
                         {/* Render stats cards ONLY if not loading stats and no statsError, AND totalProjectCount is not null (meaning a fetch attempt finished) */}
                        {!isLoadingStats && !statsError && totalProjectCount !== null && (
                            <>
                                {/* Total Projects Card (Tappable to go to detailed list) */}
                                <TouchableOpacity
                                     onPress={() => goToDetailedDashboard(null)} // Default to active list
                                     // Disable if loading, has an error, or there are NO projects fetched at all (both active and completed)
                                     disabled={isLoadingStats || !!statsError || (totalProjectCount ?? 0) === 0 && allProjects.length === 0}
                                     activeOpacity={0.8}
                                >
                                    <Surface style={[styles.listItemCard, (((isLoadingStats || !!statsError || (totalProjectCount ?? 0) === 0) && allProjects.length === 0) && { opacity: 0.7 }) ]} elevation={3}>
                                        <View style={styles.listItemCardContent}>
                                            <View style={styles.listItemTextContainer}>
                                                <Text style={styles.listItemCardTitle}>Total Projects</Text>
                                                <Text style={styles.listItemCardCount}>{totalProjectCount ?? '-'}</Text>
                                                 {/* Show different tap text based on project count */}
                                                <Text style={styles.listItemCardTapText}>{ ((totalProjectCount ?? 0) > 0 || allProjects.length > 0) ? 'Tap to view details' : 'No projects to view'}</Text>
                                            </View>
                                            <View style={styles.listItemIconContainer}>
                                                <MaterialCommunityIcons
                                                    name={((totalProjectCount ?? 0) > 0 || allProjects.length > 0) ? "briefcase-variant-outline" : "briefcase-off-outline"}
                                                    style={styles.listItemCardIcon}
                                                />
                                            </View>
                                        </View>
                                    </Surface>
                                </TouchableOpacity>

                                {/* Secondary Stats Container */}
                                <View style={styles.secondaryStatsContainer}>
                                     {/* Projects Assigned Card (Clickable) */}
                                    {projectAssignedCount !== null && (
                                         <TouchableOpacity
                                             style={styles.secondaryStatButton}
                                             onPress={() => goToDetailedDashboard(getProjectStatusString(5))} // Navigate and filter by Assigned (status 5)
                                              disabled={isLoadingStats || !!statsError || (projectAssignedCount ?? 0) === 0}
                                             activeOpacity={0.8}
                                         >
                                            <Surface style={[styles.secondaryStatCard, ((isLoadingStats || !!statsError || (projectAssignedCount ?? 0) === 0) && { opacity: 0.7 }) ]} elevation={1}>
                                                <MaterialCommunityIcons name="clipboard-text-outline" style={styles.secondaryStatIcon} color={COLOR_ASSIGNED} />
                                                <View style={styles.secondaryStatTextContainer}>
                                                    <Text style={styles.secondaryStatLabel}>Projects Assigned</Text>
                                                    <Text style={[styles.secondaryStatValue, {color: COLOR_ASSIGNED}]}>{projectAssignedCount ?? '-'}</Text>
                                                </View>
                                            </Surface>
                                         </TouchableOpacity>
                                    )}
                                    {/* Projects Ongoing Card (Clickable) */}
                                    {ongoingProjectCount !== null && (
                                        <TouchableOpacity
                                             style={styles.secondaryStatButton}
                                             onPress={() => goToDetailedDashboard(getProjectStatusString(10))} // Navigate and filter by Ongoing (status 10)
                                             disabled={isLoadingStats || !!statsError || (ongoingProjectCount ?? 0) === 0}
                                             activeOpacity={0.8}
                                        >
                                            <Surface style={[styles.secondaryStatCard, ((isLoadingStats || !!statsError || (ongoingProjectCount ?? 0) === 0) && { opacity: 0.7 }) ]} elevation={1}>
                                                <MaterialCommunityIcons name="progress-wrench" style={styles.secondaryStatIcon} color={COLOR_INFO} />
                                                <View style={styles.secondaryStatTextContainer}>
                                                    <Text style={styles.secondaryStatLabel}>Projects Ongoing</Text>
                                                    <Text style={[styles.secondaryStatValue, {color: COLOR_INFO}]}>{ongoingProjectCount ?? '-'}</Text>
                                                </View>
                                            </Surface>
                                        </TouchableOpacity>
                                    )}
                                    {/* Projects On Hold Card (Clickable) */}
                                    {projectOnHoldCount !== null && (
                                         <TouchableOpacity
                                             style={styles.secondaryStatButton}
                                             onPress={() => goToDetailedDashboard(getProjectStatusString(15))} // Navigate and filter by Hold (status 15)
                                             disabled={isLoadingStats || !!statsError || (projectOnHoldCount ?? 0) === 0}
                                             activeOpacity={0.8}
                                         >
                                            <Surface style={[styles.secondaryStatCard, ((isLoadingStats || !!statsError || (projectOnHoldCount ?? 0) === 0) && { opacity: 0.7 }) ]} elevation={1}>
                                                <MaterialCommunityIcons name="pause-circle-outline" style={styles.secondaryStatIcon} color={COLOR_WARNING} />
                                                <View style={styles.secondaryStatTextContainer}>
                                                    <Text style={styles.secondaryStatLabel}>Projects on Hold</Text>
                                                    <Text style={[styles.secondaryStatValue, {color: COLOR_WARNING}]}>{projectOnHoldCount ?? '-'}</Text>
                                                </View>
                                            </Surface>
                                         </TouchableOpacity>
                                    )}
                                    {/* Projects Completed Card (Clickable) */}
                                    {totalAssetCount !== null && (
                                        <TouchableOpacity
                                             style={styles.secondaryStatButton}
                                             onPress={() => goToDetailedDashboard(getProjectStatusString(COMPLETED_PROJECT_STATUS_CODE))} // Navigate and filter by Completed (status 20)
                                             disabled={isLoadingStats || !!statsError || (totalAssetCount ?? 0) === 0}
                                             activeOpacity={0.8}
                                        >
                                            <Surface style={[styles.secondaryStatCard, ((isLoadingStats || !!statsError || (totalAssetCount ?? 0) === 0) && { opacity: 0.7 }) ]} elevation={1}>
                                                <MaterialCommunityIcons name="archive-outline" style={styles.secondaryStatIcon} color={COLOR_SECONDARY_ACCENT} />
                                                <View style={styles.secondaryStatTextContainer}>
                                                    <Text style={styles.secondaryStatLabel}>Completed</Text>
                                                    <Text style={[styles.secondaryStatValue, {color: COLOR_SECONDARY_ACCENT}]}>{totalAssetCount ?? '-'}</Text>
                                                </View>
                                            </Surface>
                                        </TouchableOpacity>
                                    )}
                                     {/* Total Amount Card - Uncomment if needed */}
                                     {/* {totalAmount !== null && (
                                        <Surface style={styles.secondaryStatCard} elevation={1}>
                                            <MaterialCommunityIcons name="cash-multiple" style={styles.secondaryStatIcon} color={COLOR_SUCCESS} />
                                            <View style={styles.secondaryStatTextContainer}>
                                                <Text style={styles.secondaryStatLabel}>Total Est. Amount</Text>
                                                <Text style={[styles.secondaryStatValue, {color: COLOR_SUCCESS, fontSize: (totalAmount ?? 0) > 9999999 ? 16 : 19}]} numberOfLines={1} adjustsFontSizeToFit>{formatCurrency(totalAmount)}</Text>
                                            </View>
                                        </Surface>
                                    )} */}
                                </View>
                            </>
                        )}
                         {/* Show message if stats loaded, no error, but count is 0 */}
                         {!isLoadingStats && !statsError && totalProjectCount !== null && (totalProjectCount ?? 0) === 0 && allProjects.length === 0 && (
                             <View style={[styles.centeredMessageContainer, { minHeight: 200 }]}>
                                <MaterialCommunityIcons name="briefcase-search-outline" size={48} color={COLOR_TEXT_PLACEHOLDER} />
                                <Text style={styles.emptyText}>No projects assigned to you.</Text>
                                <Text style={styles.emptySubtext}>Pull down to refresh or contact support if this seems incorrect.</Text>
                             </View>
                         )}
                    </View>
                )}

                {/* --- Screen 2: Detailed Project List --- */}
                {showDetailedDashboard && (
                    <View style={styles.screen2Container}>
                        {/* Search Bar */}
                        <View style={styles.searchContainer}>
                            <Searchbar
                                placeholder="Search by name, agency, or scheme" // More descriptive placeholder
                                onChangeText={setSearchQuery}
                                value={searchQuery}
                                style={styles.searchbar}
                                inputStyle={styles.searchInput}
                                iconColor={COLOR_TEXT_PLACEHOLDER}
                                placeholderTextColor={COLOR_TEXT_PLACEHOLDER}
                                elevation={1}
                                clearIcon="close-circle"
                                editable={!((isLoadingProjects || isLoadingStatus) && !refreshing)}
                            />
                        </View>

                        {/* Filter Chips Section */}
                        <View style={styles.filtersSection}>
                             {/* Show filter loading state */}
                             {isLoadingStatus && !refreshing && (
                                 <View style={styles.filtersLoadingContainer}>
                                    <ActivityIndicator color={COLOR_TEXT_PLACEHOLDER} size="small" />
                                    <Text style={styles.filtersLoadingText}>Loading filters...</Text>
                                 </View>
                             )}
                             {/* Show filter error state if filters failed and no options loaded */}
                             {!isLoadingStatus && statusError && statusOptions.length === 0 && (
                                  <Surface style={[styles.messageCard, styles.statusErrorCard]} elevation={1}>
                                    <MaterialCommunityIcons name="alert-circle-outline" size={24} color={COLOR_ERROR} />
                                    <Text style={styles.statusErrorText}>Could not load filters.</Text>
                                </Surface>
                             )}

                            {/* Show filter chips if filters are loaded (even if empty) or if a filter is selected */}
                            {!isLoadingStatus && !statusError && (statusOptions.length > 0 || selectedFilter !== null) && (
                                <View style={styles.filtersContainer}>
                                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filtersScroll}>
                                        {/* Always show 'All' chip */}
                                         {/* Count for "All" is the total number of active projects (`projects` state) */}
                                        <Chip
                                            icon="format-list-bulleted"
                                            selected={selectedFilter === null}
                                            onPress={() => setSelectedFilter(null)}
                                            style={[styles.filterChip, selectedFilter === null && styles.filterChipSelected]}
                                            textStyle={[styles.filterChipText, selectedFilter === null && styles.filterChipSelected && { color: COLOR_TEXT_ON_DARK }]}
                                            selectedColor={COLOR_PRIMARY_ACTION}
                                            rippleColor={COLOR_PRIMARY_ACTION + '50'}
                                            disabled={isLoadingProjects && !refreshing}
                                        >All ({projects.length})</Chip>

                                        {/* Map over the fetched and filtered status options (excluding completed) */}
                                        {statusOptions.map((option) => {
                                            // Count projects for each status filter from the *active* projects list (`projects` state)
                                            const statusCount = projects.filter(p => p.projectStatus === option.StatusCode).length;
                                            // Only render chip if there is at least one project with this status in the active list
                                            // OR if it's the currently selected filter (even if count is 0 due to search/previous filter)
                                            if (statusCount === 0 && selectedFilter !== option.StatusName) {
                                                return null;
                                            }
                                            const chipColor = statusNameToDisplayColor[option.StatusName] || COLOR_TEXT_PLACEHOLDER;

                                            return (
                                                <Chip
                                                    key={option.StatusCode}
                                                    selected={selectedFilter === option.StatusName}
                                                    onPress={() => setSelectedFilter(option.StatusName)}
                                                    style={[
                                                        styles.filterChip,
                                                        { borderColor: chipColor + '80' },
                                                        selectedFilter === option.StatusName && styles.filterChipSelected,
                                                        selectedFilter === option.StatusName && { backgroundColor: chipColor + '1A', borderColor: chipColor }
                                                    ]}
                                                    textStyle={[
                                                        styles.filterChipText,
                                                        { color: chipColor },
                                                        selectedFilter === option.StatusName && { color: chipColor, fontWeight: 'bold' }
                                                    ]}
                                                    selectedColor={chipColor}
                                                    rippleColor={chipColor + '50'}
                                                    disabled={isLoadingProjects && !refreshing}
                                                >
                                                    {option.StatusName} ({statusCount})
                                                </Chip>
                                            );
                                        })}
                                        {/* Special chip for "Completed" status if it's currently selected OR if there are completed projects */}
                                        {(selectedFilter === fallbackStatusCodeToName[COMPLETED_PROJECT_STATUS_CODE] || (totalAssetCount ?? 0) > 0) && (
                                            <Chip
                                                selected={selectedFilter === fallbackStatusCodeToName[COMPLETED_PROJECT_STATUS_CODE]}
                                                onPress={() => setSelectedFilter(selectedFilter === fallbackStatusCodeToName[COMPLETED_PROJECT_STATUS_CODE] ? null : fallbackStatusCodeToName[COMPLETED_PROJECT_STATUS_CODE])}
                                                style={[styles.filterChip, selectedFilter === fallbackStatusCodeToName[COMPLETED_PROJECT_STATUS_CODE] && styles.filterChipSelected, {
                                                   borderColor: COLOR_SUCCESS + '80',
                                                }, selectedFilter === fallbackStatusCodeToName[COMPLETED_PROJECT_STATUS_CODE] && { backgroundColor: COLOR_SUCCESS + '1A', borderColor: COLOR_SUCCESS }]}
                                                 textStyle={[styles.filterChipText, { color: COLOR_SUCCESS }, selectedFilter === fallbackStatusCodeToName[COMPLETED_PROJECT_STATUS_CODE] && { fontWeight: 'bold' }]}
                                                 selectedColor={COLOR_SUCCESS}
                                                 rippleColor={COLOR_SUCCESS + '50'}
                                                 icon="archive-outline"
                                                 disabled={isLoadingProjects && !refreshing}
                                            >
                                                {fallbackStatusCodeToName[COMPLETED_PROJECT_STATUS_CODE]} ({allProjects.filter(p => p.projectStatus === COMPLETED_PROJECT_STATUS_CODE).length}) {/* Show count of completed projects from allProjects */}
                                            </Chip>
                                        )}
                                    </ScrollView>
                                </View>
                            )}
                             {/* Show message if filters loaded, no error, but no options available (and no filter selected) */}
                             {!isLoadingStatus && !statusError && statusOptions.length === 0 && selectedFilter === null && (
                                 <View style={styles.filtersEmptyContainer}>
                                     <Text style={styles.filtersEmptyText}>No filter options available.</Text>
                                 </View>
                             )}
                        </View>


                        {/* Project List Section */}
                        <View style={styles.workOrdersContainer}>
                            <View style={styles.sectionHeader}>
                                <Text style={styles.sectionTitle}>
                                    {selectedFilter === null ? 'Active Projects' : `${selectedFilter} Projects`}
                                </Text>
                                {/* Only show badge if not loading and no projects error */}
                                {!isLoadingProjects && !projectsError && (<Badge style={styles.countBadge} size={20}>{filteredProjects.length}</Badge>)}
                            </View>

                            {/* Loading/Error states for Projects List */}
                            {isLoadingProjects && !refreshing && (
                                <View style={styles.centeredMessageContainer}>
                                    <ActivityIndicator color={COLOR_PRIMARY_ACTION} style={{ marginVertical: 30 }} size="large" />
                                    <Text style={styles.loadingText}>Loading Projects List...</Text>
                                </View>
                            )}
                            {/* Show project error if projectsError is present */}
                            {!isLoadingProjects && projectsError && (
                                <Surface style={[styles.messageCard, styles.errorCard]} elevation={1}>
                                    <MaterialCommunityIcons name="alert-circle-outline" size={30} color={COLOR_ERROR} />
                                    <Text style={styles.errorText}>Error loading projects list</Text>
                                    <Text style={styles.errorDetails}>{projectsError}</Text>
                                     {/* Only show retry if the error isn't authentication related */}
                                    {!projectsError.toLowerCase().includes("token") && !projectsError.toLowerCase().includes("session") && !projectsError.toLowerCase().includes("401") && !projectsError.toLowerCase().includes("403") && (<Button mode="contained" onPress={fetchProjects} style={styles.retryButton} buttonColor={COLOR_ERROR} textColor={COLOR_SURFACE} icon="refresh">Retry Projects</Button>)}
                                </Surface>
                            )}

                            {/* Project List or Empty State */}
                             {/* Only render list or empty state if not loading AND no projectsError */}
                            {!isLoadingProjects && !projectsError && (
                                <>
                                    {filteredProjects.length === 0 ? (
                                        <View style={styles.emptyContainer}>
                                            {/* Icon based on whether filters/search are active */}
                                            <MaterialCommunityIcons name={searchQuery !== '' || selectedFilter !== null ? "filter-variant-remove" : "briefcase-search-outline"} size={48} color={COLOR_TEXT_PLACEHOLDER} />
                                             {/* Differentiate empty state message based on context */}
                                             { // Condition for showing the "No projects assigned" message:
                                               // No projects were fetched at all (allProjects is empty)
                                             allProjects.length === 0 ? (
                                                <>
                                                     <Text style={styles.emptyText}>No projects assigned</Text>
                                                     <Text style={styles.emptySubtext}>Pull down to refresh or contact support if this seems incorrect.</Text>
                                                </>
                                             ) : ( // Projects were fetched, but none match the current filter/search
                                                <>
                                                    <Text style={styles.emptyText}>No projects match filter</Text>
                                                    <Text style={styles.emptySubtext}>Try adjusting your search or filter settings.</Text>
                                                     {(searchQuery !== '' || selectedFilter !== null) && (
                                                         <Button mode="outlined" onPress={() => { setSearchQuery(''); setSelectedFilter(null); }} style={styles.clearFilterButton} labelStyle={{ fontSize: 13 }} icon="filter-remove-outline" textColor={COLOR_PRIMARY_ACTION} rippleColor={COLOR_PRIMARY_ACTION + '30'}>Clear Filters</Button>
                                                     )}
                                                </>
                                             )}
                                        </View>
                                    ) : (
                                        <FlatList
                                             data={filteredProjects}
                                             renderItem={renderProjectItem}
                                             keyExtractor={(item) => item.projectID.toString()}
                                             scrollEnabled={false}
                                             ListFooterComponent={<View style={{ height: 20 }} />} // Keep this for a gap *within* the FlatList itself
                                             initialNumToRender={10}
                                             maxToRenderPerBatch={10}
                                             windowSize={10}
                                             extraData={{ searchQuery, selectedFilter, statusNameToCodeMap }} // Pass extra data to ensure FlatList updates
                                        />
                                    )}
                                </>
                            )}
                        </View>
                    </View>
                )}
            </ScrollView>

        </View>
    );
};

// --- Styles ---
const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: COLOR_BACKGROUND, },
    backgroundAnimationContainer: { position: 'absolute', bottom: 0, left: 0, right: 0, height: BACKGROUND_ANIMATION_HEIGHT, zIndex: 0, backgroundColor: COLOR_BACKGROUND, },
    lottieAnimation: { width: '100%', height: '100%', },
    gradientOverlay: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, zIndex: 1, },
    appbar: { backgroundColor: COLOR_APPBAR_BG, height: Platform.OS === 'ios' ? 75 : 65, paddingTop: Platform.OS === 'ios' ? 10 : 0, elevation: 4, zIndex: 10, },
    appbarContent: { flex: 1, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 5, width: '100%', },
    appbarTitleContainer: { flex: 1, justifyContent: 'center', alignItems: 'flex-start', marginLeft: Platform.OS === 'ios' ? -20 : 0, paddingLeft: 10, },
    appbarTitleContainerNoBack: { marginLeft: 15, paddingLeft: 0, },
    appbarTitle: { fontSize: 20, fontWeight: 'bold', color: COLOR_TEXT_ON_DARK, textAlign: 'left', width: '100%', },
    appbarSubtitle: { fontSize: 13, color: COLOR_TEXT_ON_DARK, opacity: 0.8, marginTop: -2, textAlign: 'left', width: '100%', },
    appbarActions: { paddingHorizontal: 5, },
    contentArea: { flex: 1, backgroundColor: 'transparent', zIndex: 2, },
    scrollContent: { paddingHorizontal: 16, paddingTop: 16, flexGrow: 1, }, // paddingBottom handled by style prop

    screen1Container: { backgroundColor: 'transparent', },
    listItemButton: { width: '100%', marginBottom: 20, },
    listItemCard: { borderRadius: 15, backgroundColor: COLOR_PRIMARY_ACTION, overflow: 'hidden', shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 6, elevation: 6, },
    listItemCardContent: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 25, paddingHorizontal: 20,paddingBottom: 40  },
    listItemTextContainer: { flex: 1, marginRight: 15, },
    listItemCardTitle: { fontSize: 18, fontWeight: '600', color: COLOR_TEXT_ON_DARK, marginBottom: 8, },
    listItemCardCount: { fontSize: 48, fontWeight: 'bold', color: COLOR_TEXT_ON_DARK, lineHeight: 50, },
    listItemCardTapText: { fontSize: 13, color: COLOR_TEXT_ON_DARK, opacity: 0.8, marginTop: 5, },
    listItemIconContainer: { width: 65, height: 65, borderRadius: 32.5, backgroundColor: 'rgba(255, 255, 255, 0.15)', justifyContent: 'center', alignItems: 'center', },
    listItemCardIcon: { color: COLOR_TEXT_ON_DARK, fontSize: 34, },

    secondaryStatsContainer: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginHorizontal: '-1%', marginBottom: 20, marginTop: 20,},
    secondaryStatButton: { width: '48%', marginHorizontal: '1%', marginBottom: 12, },
    secondaryStatCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLOR_SURFACE, borderRadius: 10, paddingVertical: 18, paddingHorizontal: 12, borderWidth: StyleSheet.hairlineWidth, borderColor: COLOR_BORDER, elevation: 1, minHeight: 85, },
    secondaryStatIcon: { fontSize: 28, marginRight: 10, },
    secondaryStatTextContainer: { flex: 1, },
    secondaryStatLabel: { fontSize: 13.5, color: COLOR_TEXT_PLACEHOLDER, fontWeight: '500', marginBottom: 3, lineHeight: 18, },
    secondaryStatValue: { fontSize: 20, fontWeight: 'bold', lineHeight: 26, },

    screen2Container: { backgroundColor: 'transparent', },
    searchContainer: { marginBottom: 16, },
    searchbar: { backgroundColor: COLOR_SURFACE, borderRadius: 25, borderWidth: 1, borderColor: COLOR_BORDER, elevation: 1, height: 48, justifyContent: 'center', },
    searchInput: { fontSize: 15, paddingLeft: 0, color: COLOR_TEXT_PRIMARY, textAlignVertical: 'center', paddingTop: Platform.OS === 'ios' ? 2 : 0, },

    filtersSection: { marginBottom: 10, },
    filtersLoadingContainer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 10, },
    filtersLoadingText: { fontSize: 14, color: COLOR_TEXT_PLACEHOLDER, marginLeft: 8, },
    statusErrorCard: { paddingVertical: 10, paddingHorizontal: 15, backgroundColor: COLOR_ERROR + '15', borderColor: COLOR_ERROR + '40', flexDirection: 'row', alignItems: 'center', marginBottom: 16, borderRadius: 8, },
    statusErrorText: { fontSize: 13, color: COLOR_ERROR, fontWeight: '500', marginLeft: 8, flex: 1, },
     filtersEmptyContainer: { paddingVertical: 10, paddingHorizontal: 15, alignItems: 'center', },
     filtersEmptyText: { fontSize: 13, color: COLOR_TEXT_PLACEHOLDER, },

    filtersContainer: { marginBottom: 10, },
    filtersScroll: { paddingBottom: 4, paddingHorizontal: 2, },
    filterChip: { marginRight: 8, backgroundColor: COLOR_SURFACE, borderWidth: 1, borderColor: COLOR_BORDER, height: 36, justifyContent: 'center', paddingHorizontal: 4, minWidth: 60, },
    filterChipSelected: { backgroundColor: COLOR_PRIMARY_ACTION, }, // Keep original selected style for primary chip color
    filterChipText: { color: COLOR_TEXT_PLACEHOLDER, fontWeight: '500', fontSize: 13, lineHeight: 16, },

    workOrdersContainer: {},
    sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, paddingHorizontal: 4, },
    sectionTitle: { fontSize: 18, fontWeight: 'bold', color: COLOR_TEXT_PRIMARY, },
    countBadge: { backgroundColor: COLOR_PRIMARY_ACTION, color: COLOR_TEXT_ON_DARK, fontWeight: 'bold', minWidth: 20, textAlign: 'center', paddingHorizontal: 4 },

    projectListItem: { marginBottom: 12, },
    projectCard: { borderRadius: 12, backgroundColor: COLOR_SURFACE, borderWidth: StyleSheet.hairlineWidth, borderColor: COLOR_BORDER, overflow: 'hidden', paddingVertical: 15, paddingHorizontal: 18, position: 'relative', elevation: 1, },
    cardContentContainer: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', zIndex: 1, backgroundColor: 'transparent', },
    textContentArea: { flex: 1, paddingRight: 10, backgroundColor: 'transparent', },
    projectIDLabel: { fontSize: 11, color: COLOR_TEXT_PLACEHOLDER, marginBottom: 4, },
    projectNameText: { fontSize: 16, fontWeight: 'bold', color: COLOR_TEXT_PRIMARY, marginBottom: 10, lineHeight: 22, },
    detailRowNew: { flexDirection: 'row', alignItems: 'center', marginBottom: 6, },
    detailIcon: { marginRight: 8, width: 16, textAlign: 'center', },
    detailLabel: { fontSize: 13, color: COLOR_TEXT_PLACEHOLDER, fontWeight: '500', minWidth: 75, marginRight: 5, },
    detailValue: { fontSize: 13, color: COLOR_TEXT_PRIMARY, flexShrink: 1, fontWeight: '500', lineHeight: 18, },
    iconPlaceholderArea: { justifyContent: 'center', alignItems: 'center', paddingLeft: 5, zIndex: 1, backgroundColor: 'transparent', },

    centeredMessageContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 30, marginTop: 20, minHeight: 150, backgroundColor: 'transparent', },
    messageCard: { borderRadius: 12, padding: 20, alignItems: 'center', borderWidth: 1, marginVertical: 15, width: '100%', },
    errorCard: { borderColor: COLOR_ERROR, backgroundColor: COLOR_ERROR + '15', },
    errorTextLarge: { color: COLOR_ERROR, fontWeight: 'bold', marginTop: 12, textAlign: 'center', fontSize: 16, lineHeight: 22, },
    errorText: { color: COLOR_ERROR, fontWeight: 'bold', marginTop: 8, textAlign: 'center', fontSize: 15, },
    errorDetails: { color: COLOR_ERROR, fontSize: 13, marginTop: 4, textAlign: 'center', opacity: 0.8, paddingHorizontal: 10, },
    loadingText: { marginTop: 12, fontSize: 15, color: COLOR_TEXT_PLACEHOLDER, },
    retryButton: { marginTop: 15, paddingHorizontal: 15, borderRadius: 20, },
    emptyContainer: { alignItems: 'center', justifyContent: 'center', paddingVertical: 40, paddingHorizontal: 20, backgroundColor: COLOR_SURFACE + 'B3', borderRadius: 12, borderWidth: 1, borderColor: COLOR_BORDER, marginTop: 10, minHeight: 200, },
    emptyText: { fontSize: 16, fontWeight: '500', marginTop: 16, color: COLOR_TEXT_PLACEHOLDER, textAlign: 'center', },
    emptySubtext: { fontSize: 14, color: COLOR_TEXT_PLACEHOLDER, marginTop: 8, textAlign: 'center', lineHeight: 20, opacity: 0.8, },
    clearFilterButton: { marginTop: 20, borderColor: COLOR_PRIMARY_ACTION, borderWidth: 1.2, paddingHorizontal: 15, },
});


export default DashboardScreen;