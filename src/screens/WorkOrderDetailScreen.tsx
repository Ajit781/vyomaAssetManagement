/**
 * WorkOrderDetailScreen.tsx
 *
 * Displays details for a specific project/work order.
 * Fetches project details and timeline history.
 * Allows users to navigate to Add Field Update screen.
 * Handles loading, error, and data display states.
 *
 * - Conditional visibility of the "Field Survey Update" button based on project status.
 * - Button is hidden if project status is 'Completed' (20) or 'On Hold' (15).
 * - Button is now visible for ALL user types (except while user type loading)
 *   if project status allows update.
 * - Button text changes to "Flag an issue (optional)" for user type '50'.
 * - Opens map app showing navigation from user's location to project location.
 * - Calculates and displays straight-line distance from user's location to project locations.
 * - Fix: Revised useEffect dependencies to prevent infinite reload loop.
 * - Fix: Added explicit check for `distanceInfo` being undefined in location rendering to prevent TypeError.
 *
 */

// --- Core React/React Native Imports ---
import type React from "react";
import { useState, useEffect, useCallback, useRef } from "react";
import {
  StyleSheet,
  View,
  ScrollView,
  Alert,
  Platform,
  LayoutAnimation,
  UIManager,
  Animated,
  Easing,
  ActivityIndicator,
  Linking,
  Image,
} from "react-native";

// --- UI Library Imports ---
import {
  Text,
  Appbar,
  Surface,
  Button,
  Divider,
  List,
  Snackbar,
  useTheme,
} from "react-native-paper";
import { SafeAreaView } from "react-native-safe-area-context";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { API_ENDPOINTS } from '../../services/api-service'; // Adjust path if needed

// --- Expo Imports ---
import * as SecureStore from "expo-secure-store";
import * as NavigationBar from 'expo-navigation-bar';
import * as Location from 'expo-location';


// --- Navigation Imports ---
import type { StackNavigationProp } from "@react-navigation/stack";
import type { RouteProp } from "@react-navigation/native";
import type { RootStackParamList } from "../types/navigation"; // Adjust path if needed

// --- Platform Specific Setup ---
if (Platform.OS === "android" && UIManager.setLayoutAnimationEnabledExperimental) {
  try { UIManager.setLayoutAnimationEnabledExperimental(true); }
  catch (error) { console.warn("WorkOrderDetailScreen: Failed to enable LayoutAnimation:", error); }
}

// --- Type Definitions ---
interface NodalOfficer { id: number | string; name: string; designation?: string; }
interface LocationPoint { latitude: number; longitude: number; description?: string; }
interface Task { id: string; title: string; completed: boolean; }
interface ProjectDetail {
    projectID: number; projectDistrictID: number; projectType: string | null; projectDeparmentID: number; departmentName?: string | null; projectName: string | null; projectAmount: number | null; natureofWork: string | null; projectDescription: string | null; projectStartDate: string | null; projectEndDate: string | null; sourceofFund: string | null; projectExpectedCompletionDate: string | null; DefectLiabilityPeriod: string | null; step: number | string | null; projectStatus: number; nodalOfficers?: NodalOfficer[]; locationData?: LocationPoint[]; scheme?: string | null; assignedTo?: string | null; priority?: string | null; category?: string | null; tasks?: Task[] | null;
}
interface ProjectStatusLog {
    projectStatuslogID: number; projectID: number; projectStatusID: number; projectState: string; documentPath: string | null; ipAddress?: string; macAddress?: string; deviceID?: string; Remarks: string; CreatedOn: string; userFullName?: string;
}
type WorkOrderDetailScreenRouteParams = { projectId: number; updateSuccess?: boolean; };
type WorkOrderDetailScreenNavigationProp = StackNavigationProp<RootStackParamList & { WorkOrderDetail: WorkOrderDetailScreenRouteParams }, "WorkOrderDetail">;
type WorkOrderDetailScreenRouteProp = RouteProp<RootStackParamList & { WorkOrderDetail: WorkOrderDetailScreenRouteParams }, "WorkOrderDetail">;

interface WorkOrderDetailScreenProps {
  navigation: WorkOrderDetailScreenNavigationProp;
  route: WorkOrderDetailScreenRouteProp;
}

// --- Constants ---
const TOKEN_KEY = "authToken";
const USER_TYPE_KEY = "userTypeId"; // Key to fetch user type from SecureStore
const TYPE_50_VALUE = '50'; // The string value representing user type 50
const API_BASE_URL = "https://wbassetmgmtservice.link"; // Ensure this is the correct base URL
const DEFAULT_NAV_BAR_COLOR = '#0C0950';

// --- Project Status Constants (Matching API status codes) ---
const COMPLETED_PROJECT_STATUS_CODE = 20; // Status code for 'Completed' or 'Asset'
const ON_HOLD_PROJECT_STATUS_CODE = 15; // Status code for 'On Hold'

// --- Project Status Maps & Colors ---
const projectStatusMap: { [key: number]: string } = {
    5: 'Assigned',
    10: 'Ongoing',
    15: 'Hold',
    20: 'Completed',
    0: 'Pending',
    1: 'Approved',
    4: 'Cancelled',
    // Check for duplicate code 10 for 'Review' - assuming Ongoing (10) is primary
};
const newStatusColors: { [key: string]: string } = {
    'Assigned': '#4CAF50',
    'Ongoing': '#1976D2',
    'Hold': '#888888',
    'Completed': '#388E3C',
    'Pending': '#FFA000',
    'Approved': '#1976D2',
    'Cancelled': '#D32F2F',
    // 'Review': '#FFA000', // If 10 maps to Review as well, need to handle this conflict
    'Unknown': '#666666',
};


// --- Haversine Formula for Distance Calculation (km) ---
function calculateHaversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371; // Radius of Earth in kilometers
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
              Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
              Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const distance = R * c; // Distance in km
    return distance;
}


// --- Styles Function ---
const getStyles = (theme: ReactNativePaper.Theme) => StyleSheet.create({
    flexOne: { flex: 1 },
    mainContentContainer: { flex: 1, backgroundColor: '#F4F6F8' },
    scrollView: { flex: 1 },
    scrollContentContainer: { paddingVertical: 16, paddingHorizontal: 0, flexGrow: 1, paddingBottom: 40 },
    appbar: { backgroundColor: DEFAULT_NAV_BAR_COLOR },
    loadingAppbar: { elevation: 0 },
    standardAppbar: { elevation: 4 },
    appbarContentCentered: { alignItems: 'center', justifyContent: 'center' },
    appbarTitle: { fontWeight: "bold", fontSize: 19, color: '#FFFFFF', textAlign: 'center' },
    appbarActionPlaceholder: { width: 48, height: 48, justifyContent: 'center', alignItems: 'center', marginRight: 8 },
    appbarActivityIndicator: { marginRight: 16 },
    loadingBackground: { backgroundColor: DEFAULT_NAV_BAR_COLOR },
    errorBackground: { backgroundColor: '#FFF8F8' },
    centeredContent: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 32 },
    loadingContentContainer: { flex: 1, justifyContent: "center", alignItems: "center", paddingHorizontal: 32, paddingBottom: 50 },
    loadingIcon: { marginBottom: 24, opacity: 0.7 },
    loadingIndicatorEnhanced: { marginBottom: 16, transform: [{ scale: 1.2 }] },
    loadingTextEnhanced: { fontSize: 18, fontWeight: '500', textAlign: 'center', color: '#FFFFFF' },
    loadingSubText: { fontSize: 15, textAlign: 'center', marginTop: 4, color: '#FFFFFFB3' },
    errorIcon: { marginBottom: 20 },
    errorTitle: { fontSize: 22, fontWeight: "bold", textAlign: "center", marginBottom: 10, color: '#D32F2F' },
    errorTitleNotFound: { fontSize: 22, fontWeight: "bold", textAlign: "center", marginBottom: 10, color: '#666666' },
    errorDetailsText: { fontSize: 15, textAlign: "center", lineHeight: 22, marginBottom: 24, color: '#666666' },
    retryButton: { minWidth: "50%", paddingVertical: 8, borderRadius: 20, elevation: 2, marginTop: 12 },
    goBackButton: { marginTop: 12 },
    card: { borderRadius: 12, marginBottom: 16, backgroundColor: '#FFFFFF', overflow: "hidden", elevation: 1, borderWidth: StyleSheet.hairlineWidth, borderColor: '#E0E0E0', marginHorizontal: 12, },
    cardContentPadding: { padding: 16, },
    sectionHeader: { flexDirection: "row", alignItems: "center", marginBottom: 14, paddingBottom: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#E0E0E0' },
    sectionTitle: { fontSize: 17, fontWeight: "bold", marginLeft: 10, color: '#333333' },
    cardDividerThin: { height: StyleSheet.hairlineWidth, marginVertical: 14, backgroundColor: '#E0E0E0' },
    primaryInfoCardGradient: { minHeight: 110, paddingVertical: 24, paddingHorizontal: 16, justifyContent: 'center', marginBottom: 16, borderRadius: 12, marginHorizontal: 12, elevation: 3, },
    gradientCardContent: { alignItems: 'center' },
    primaryInfoProjectNameGradient: { fontSize: 24, fontWeight: "bold", lineHeight: 30, color: '#FFFFFF', textAlign: 'center', marginBottom: 12, },
    statusBadgeContainer: { flexDirection: 'row', alignItems: 'center', paddingVertical: 5, paddingHorizontal: 12, borderRadius: 14, marginBottom: 10, },
    statusBadgeDot: { width: 9, height: 9, borderRadius: 4.5, marginRight: 7, },
    statusBadgeText: { fontSize: 14, fontWeight: 'bold', },
    projectAmountTextGradient: { fontSize: 19, fontWeight: '600', color: '#E1F5FE', textAlign: 'center', marginBottom: 4, },
    projectIdTextGradient: { fontSize: 13, color: '#B0BEC5', textAlign: 'center', },
    descriptionContainer: { backgroundColor: '#F8F9FA', paddingVertical: 12, paddingHorizontal: 14, borderRadius: 6, marginBottom: 14, borderWidth: StyleSheet.hairlineWidth, borderColor: '#EEEEEE' },
    descriptionText: { fontSize: 15, lineHeight: 22, color: '#555555' },
    detailsGrid: { marginTop: 10, },
    detailListItem: { paddingVertical: 8, paddingHorizontal: 0, minHeight: 55, },
    detailListIcon: { marginRight: 18, marginLeft: 0, backgroundColor: 'transparent', alignSelf: 'center', width: 26, height: 26, alignItems: 'center', justifyContent: 'center' },
    detailListTitle: { fontSize: 15, fontWeight: '600', color: '#333333', marginBottom: 3 },
    detailListDescription: { fontSize: 13, color: '#666666' },
    detailSectionDivider: { marginVertical: 12, height: StyleSheet.hairlineWidth, backgroundColor: '#E0E0E0', marginLeft: 60 },
    nodalOfficerItem: { paddingVertical: 8, paddingHorizontal: 0 },
    nodalOfficerTitle: { fontSize: 15, fontWeight: '600', color: '#333333' },
    nodalOfficerDescription: { fontSize: 13, color: '#666666' },
    subSectionTitle: { fontSize: 15, fontWeight: "bold", marginBottom: 10, color: '#444444', marginTop: 14, paddingLeft: 0, },
    taskItem: { paddingHorizontal: 10, paddingVertical: 10, backgroundColor: '#F9F9F9', borderRadius: 6, marginBottom: 8, borderWidth: StyleSheet.hairlineWidth, borderColor: '#E0E0E0' },
    taskTitle: { fontWeight: "600", fontSize: 15, marginBottom: 2, color: '#333333' },
    taskTitleCompleted: { textDecorationLine: "line-through", color: '#888888', fontWeight: 'normal' },
    taskDescription: { fontSize: 13, color: '#888888' },
    taskCompleteButton: { alignSelf: "center", marginRight: -8 },
    locationTextContainer: { marginTop: 10, },
    locationItem: { marginBottom: 14, paddingVertical: 12, paddingHorizontal: 14, backgroundColor: '#F8F9FA', borderRadius: 6, borderWidth: StyleSheet.hairlineWidth, borderColor: '#E0E0E0', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', },
    locationInfo: { flex: 1, marginRight: 12, },
    locationDescription: { fontSize: 15, fontWeight: 'bold', color: '#333333', marginBottom: 5, },
    locationCoordinates: { fontSize: 14, color: '#555555', fontFamily: Platform.OS === 'ios' ? 'Courier New' : 'monospace', lineHeight: 19, },
    locationDistanceText: { fontSize: 13, color: '#666666', marginTop: 3, fontStyle: 'italic' }, // Style for distance text
    openMapButton: { borderRadius: 18, height: 36, justifyContent: 'center', minWidth: 70, elevation: 0, marginVertical: 4, },
    openMapButtonLabel: { fontSize: 13, fontWeight: 'bold', marginVertical: 0, marginHorizontal: 6, lineHeight: 14, letterSpacing: 0.5, },
    timelineCard: { marginBottom: 16 },
    timelineAccordion: { backgroundColor: '#FFFFFF', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#E0E0E0', paddingHorizontal: 0, paddingVertical: 6, },
    timelineAccordionTitle: { fontSize: 17, fontWeight: 'bold', color: '#333333', marginLeft: -8, },
    timelineAccordionIcon: { marginRight: 8, marginLeft: 16, alignSelf: 'center', },
    timelineContentArea: { paddingHorizontal: 0, paddingTop: 10, paddingBottom: 10, backgroundColor: '#FDFDFD', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#EAEAEA', },
    timelinePlaceholder: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 24, paddingHorizontal: 20, minHeight: 60, },
    timelinePlaceholderText: { marginLeft: 12, fontSize: 15, color: '#666666', textAlign: 'left', flexShrink: 1, flex: 1, },
    timelineContainer: { paddingLeft: 20, paddingRight: 16, paddingTop: 10, },
    timelineItemModern: { flexDirection: 'row', paddingBottom: 28, position: 'relative', },
    timelineIconLineContainer: { width: 30, alignItems: 'center', position: 'relative', paddingTop: 5, },
    timelineIconWrapper: { width: 26, height: 26, borderRadius: 13, backgroundColor: '#E8EAF6', justifyContent: 'center', alignItems: 'center', zIndex: 1, },
    timelineNodeIcon: { },
    timelineLine: { position: 'absolute', width: 2, backgroundColor: '#D3DCEE', left: '50%', marginLeft: -1, zIndex: 0, },
    timelineLineTop: { top: 0, height: 7, },
    timelineLineBottom: { top: 24, bottom: -28, },
    timelineContentModern: { flex: 1, paddingLeft: 14, },
    timelineStateModern: { fontSize: 16, fontWeight: 'bold', color: '#1A237E', marginBottom: 7, lineHeight: 21, },
    timelineRemarksModern: { fontSize: 15, color: '#555555', marginBottom: 9, lineHeight: 20, },
    timelineUpdatedBy: { fontSize: 13.5, color: '#777777', marginBottom: 5, lineHeight: 17, },
    timelineUpdatedByLabel: { fontWeight: 'bold', },
    timelineDateModern: { fontSize: 13, color: '#888888', lineHeight: 17, },
    bottomSafeArea: { backgroundColor: '#FFFFFF', },
    bottomButtonContainer: { paddingVertical: Platform.OS === 'ios' ? 12 : 12, paddingHorizontal: 16, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#CCCCCC', },
    bottomFixedButton: { borderRadius: 25, paddingVertical: 10, elevation: 2 },
    bottomFixedButtonLabel: { fontSize: 17, fontWeight: 'bold' },
    snackbarStyle: { marginBottom: Platform.OS === 'ios' ? 10 : 20, marginHorizontal: 8, borderRadius: 4, backgroundColor: '#323232', },
});

// --- Component ---
const WorkOrderDetailScreen: React.FC<WorkOrderDetailScreenProps> = ({ navigation, route }) => {
  const { projectId } = route.params;
  const theme = useTheme();
  const styles = getStyles(theme);

  // --- State Variables ---
  const [projectDetails, setProjectDetails] = useState<ProjectDetail | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true); // Manages overall loading state for main details
  const [fetchError, setFetchError] = useState<string | null>(null);
  const fadeAnim = useRef(new Animated.Value(0.5)).current;
  const [snackbarVisible, setSnackbarVisible] = useState<boolean>(false);
  const [projectTimeline, setProjectTimeline] = useState<ProjectStatusLog[] | null>(null);
  const [isTimelineLoading, setIsTimelineLoading] = useState<boolean>(false); // Manages timeline specific loading
  const [timelineFetchError, setTimelineFetchError] = useState<string | null>(null);
  const [timelineExpanded, setTimelineExpanded] = useState<boolean>(true);

  // --- State for user type (Already Present) ---
  const [userTypeId, setUserTypeId] = useState<string | null>(null);
  const [isUserTypeLoading, setIsUserTypeLoading] = useState<boolean>(true);

  const [isGettingUserLocationForMap, setIsGettingUserLocationForMap] = useState(false); // Manages loading for map navigation initiation

  // --- State for Distance Info (Already Present) ---
  const [locationDistanceInfo, setLocationDistanceInfo] = useState<Map<number, { distanceKm: number | null; error: string | null; isLoading: boolean }>>(new Map());


  // --- Effects & Callbacks ---

  // Fetch User Type Effect (Already Present)
  useEffect(() => {
    const fetchUserType = async () => {
        console.log(`WODS: Attempting fetch user type ID from SecureStore. Key: "${USER_TYPE_KEY}"`);
        setIsUserTypeLoading(true);
        let retrievedTypeId = null;
        try {
            retrievedTypeId = await SecureStore.getItemAsync(USER_TYPE_KEY);
            if (retrievedTypeId !== null && retrievedTypeId !== undefined) {
                setUserTypeId(retrievedTypeId);
            } else {
                console.warn(`WODS: User type ID key "${USER_TYPE_KEY}" returned null/undefined.`);
                // Set user type to null if not found, which will not match TYPE_50_VALUE
                setUserTypeId(null);
                 Alert.alert("User Role Error", "Could not determine user role. Some actions may be disabled.");
            }
        } catch (error) {
            console.error(`WODS: Error fetching user type ID (Key: "${USER_TYPE_KEY}"):`, error);
            setUserTypeId(null);
             Alert.alert("Session Error", "Could not verify user role due to an error.");
        } finally {
            setIsUserTypeLoading(false);
        }
    };
    fetchUserType();
  }, []); // Fetches once on mount

  // Navigation Bar Style Effect (Already Present)
  useEffect(() => {
    let isMounted = true;
    const setStyle = async () => { if (!isMounted) return; try { await NavigationBar.setBackgroundColorAsync('#FFFFFF'); if (Platform.OS === 'android') { await NavigationBar.setButtonStyleAsync('dark'); } } catch (e) { console.warn("WODS: Failed nav bar style set:", e); } };
    const resetStyle = async () => { try { await NavigationBar.setBackgroundColorAsync(DEFAULT_NAV_BAR_COLOR); if (Platform.OS === 'android') { await NavigationBar.setButtonStyleAsync('light'); } } catch(e) { console.warn("WODS: Failed nav bar style reset:", e); } };
    const focusSub = navigation.addListener('focus', setStyle);
    const blurSub = navigation.addListener('blur', resetStyle);
    setStyle();
    return () => { isMounted = false; focusSub(); blurSub(); resetStyle().catch(e => console.warn("WODS: Cleanup nav bar reset failed:", e)); };
  }, [navigation]);

  // Snackbar Effect (Already Present)
  useEffect(() => {
    if (route.params?.updateSuccess) { console.log("WODS: Detected success flag."); setSnackbarVisible(true); navigation.setParams({ updateSuccess: undefined }); }
  }, [route.params?.updateSuccess, navigation]);

  // handleLogout (Already Present, updated to clear USER_TYPE_KEY and related states)
  const handleLogout = useCallback( async (errorMessage?: string) => {
      console.warn("Logging out...");
      // Reset relevant states to trigger UI updates and stop potential fetches
      setIsLoading(false);
      setIsTimelineLoading(false);
      setIsUserTypeLoading(false); // Important: also set user type loading to false
      setUserTypeId(null);
      setProjectDetails(null); // Clear project details on logout
      setProjectTimeline(null); // Clear timeline on logout
      setFetchError(null);
      setTimelineFetchError(null);
      setLocationDistanceInfo(new Map()); // Clear distances
      setIsGettingUserLocationForMap(false); // Stop map loading indicator

      try { await SecureStore.deleteItemAsync(TOKEN_KEY); await SecureStore.deleteItemAsync(USER_TYPE_KEY); console.log("Token and User Type ID cleared."); } catch (error) { console.error("Error clearing SecureStore during logout:", error); }
      finally { navigation.reset({ index: 0, routes: [{ name: "Login" }] }); Alert.alert( "Session Invalid", errorMessage || "Please log in again.", [{ text: "OK" }], ); }
  }, [navigation]); // Depend on navigation as it's used for reset


  // Utility Functions (Already Present)
  const getProjectStatusString = useCallback((statusNumber: number | undefined): string => { if (statusNumber === undefined) return "Unknown"; return projectStatusMap[statusNumber] || `Unknown (${statusNumber})`; }, []);
  const formatDateTime = useCallback((dateString: string | null | undefined): string => { if (!dateString) return "N/A"; try { let date = new Date(dateString); if (isNaN(date.getTime())) { const alt = dateString.replace(' ', 'T'); date = new Date(alt); if (isNaN(date.getTime())) { console.warn(`WODS: Invalid datetime: ${dateString}`); return 'Invalid Date'; } } return date.toLocaleString('en-GB', { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }); } catch (e) { console.error(`WODS: Error format datetime: ${dateString}`, e); return 'Format Error'; } }, []);
  const formatDate = useCallback((dateString: string | null | undefined): string => { if (!dateString) return "N/A"; try { let date = new Date(dateString); if (isNaN(date.getTime())) { const alt = dateString.replace(' ', 'T'); date = new Date(alt); if (isNaN(date.getTime())) { console.warn(`WODS: Invalid date: ${dateString}`); return 'Invalid Date'; } } return date.toLocaleDateString('en-GB', { year: 'numeric', month: 'short', day: 'numeric' }); } catch (e) { console.error(`WODS: Error format date: ${dateString}`, e); return 'Format Error'; } }, []);
  const formatCurrency = useCallback((value: number | null | undefined): string => { if (value === null || value === undefined || isNaN(value)) return 'N/A'; try { return value.toLocaleString('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0, minimumFractionDigits: 0 }); } catch (e) { console.error("WODS: Error format currency:", e); return `₹ ${value.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",")}`; } }, []);
  const formatDistance = (distanceKm: number | null) => { if (distanceKm === null || distanceKm === undefined) return 'N/A'; return `${distanceKm.toFixed(2)} km`; };


  // fetchProjectTimeline (Dependencies corrected)
  // Now depends only on handleLogout (which is stable)
  const fetchProjectTimeline = useCallback(async (currentProjectId: number) => {
    if (!currentProjectId) { console.warn("WODS: Cannot fetch timeline, ProjectID missing."); setIsTimelineLoading(false); setTimelineFetchError(null); setProjectTimeline(null); return; } // Added check for valid ID
    setIsTimelineLoading(true); setTimelineFetchError(null); setProjectTimeline(null); // Clear previous timeline data on new fetch
    console.log(`WODS: Fetching timeline PID: ${currentProjectId}`);
    let token: string | null = null;
    try {
        token = await SecureStore.getItemAsync(TOKEN_KEY); if (!token) { console.warn("WODS: Token miss timeline."); setTimelineFetchError("Auth token missing."); setIsTimelineLoading(false); /* Do NOT logout here, handleLogout is for critical/details fetch auth errors */ return; }
        const url = API_ENDPOINTS?.PROJECT_STATUS_LOG?.BY_ID ?? `${API_BASE_URL}/api/show-project-status-by-id`;
        const bodyData = { ProjectID: currentProjectId.toString() };
        const response = await fetch(url, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(bodyData) });
        // Handle auth errors specifically - if project details are already loaded, just show error; if not, trigger logout.
        if (response.status === 401 || response.status === 403) { if (!projectDetails) { await handleLogout(`Auth err (${response.status}) timeline.`); } else { setTimelineFetchError(`Auth error fetching timeline.`); } setIsTimelineLoading(false); return; }
        let responseText = ""; try { responseText = await response.text(); } catch (readError) { if (!response.ok) throw new Error(`HTTP ${response.status}. Failed read.`); console.error("WODS: Err read timeline text:", readError); throw new Error("Failed read timeline."); }
        if (!response.ok) { let apiMsg = `Server err (${response.status}).`; try { const errJson = JSON.parse(responseText); if (errJson.message && !errJson.message.toLowerCase().includes('sql') && !errJson.message.toLowerCase().includes('ex')) apiMsg = errJson.message; else if (response.status === 404) apiMsg = "Timeline source not found."; } catch { /* ignore */ } throw new Error(apiMsg); }
        let parsed: any; try { parsed = JSON.parse(responseText); } catch (jsonError) { console.error("WODS: Invalid JSON timeline:", responseText); throw new Error("Invalid timeline format."); }
        if (parsed.status === 0 && Array.isArray(parsed.data)) { const data: ProjectStatusLog[] = parsed.data.filter((i: any): i is ProjectStatusLog => i && typeof i.projectStatuslogID === 'number' && typeof i.projectState === 'string' && (typeof i.Remarks === 'string' || i.Remarks === null) && typeof i.CreatedOn === 'string').sort((a, b) => new Date(b.CreatedOn).getTime() - new Date(a.CreatedOn).getTime()); console.log(`WODS: Timeline items: ${data.length}.`); setProjectTimeline(data); setTimelineFetchError(null); }
        else if (parsed.status === 0 && !Array.isArray(parsed.data)) { console.error("WODS: Timeline status 0, data not array.", parsed); throw new Error(`Timeline format wrong.`); }
        else { const apiMsg = parsed.message || "API issue load timeline."; if (typeof apiMsg === 'string' && apiMsg.includes("No status found")) { console.warn(`WODS: Timeline no entries. Msg: "${apiMsg}". Set empty.`); setProjectTimeline([]); setTimelineFetchError(null); } else { console.error(`WODS: Timeline API err status/msg: ${apiMsg}`, parsed); const userErr = (typeof apiMsg === 'string' && apiMsg.length < 100 && !apiMsg.toLowerCase().includes('sql') && !apiMsg.toLowerCase().includes('ex')) ? apiMsg : "Could not get timeline history."; throw new Error(userErr); } }
    } catch (err) { console.error("WODS: Fetch timeline error:", err); const errorMsg = err instanceof Error ? err.message : "Unknown timeline error."; setTimelineFetchError(errorMsg.substring(0, 150)); setProjectTimeline(null); }
    finally { console.log("WODS: Timeline fetch finished."); setIsTimelineLoading(false); }
  }, [handleLogout]); // Dependency changed to handleLogout (stable)


  // --- Function to calculate and set distances (Already Present, Dependency corrected) ---
  // Now depends only on setLocationDistanceInfo (which is stable)
  const calculateAndSetDistances = useCallback(async (projectLocs: LocationPoint[]) => {
      if (!projectLocs || projectLocs.length === 0) {
          setLocationDistanceInfo(new Map()); // Clear distances if no locations
          console.log("WODS: No project locations provided for distance calculation.");
          return;
      }

       // Initialize state with loading status for all locations
       const initialInfo = new Map<number, { distanceKm: number | null; error: string | null; isLoading: boolean }>();
       projectLocs.forEach((_, index) => {
            // Add a check for valid lat/lon before showing loading
            if (typeof projectLocs[index]?.latitude !== 'number' || isNaN(projectLocs[index]?.latitude) ||
                typeof projectLocs[index]?.longitude !== 'number' || isNaN(projectLocs[index]?.longitude)) {
                 initialInfo.set(index, { distanceKm: null, error: 'Invalid coordinates', isLoading: false });
            } else {
                 initialInfo.set(index, { distanceKm: null, error: null, isLoading: true });
            }
       });
       setLocationDistanceInfo(new Map(initialInfo)); // Use new Map to trigger state update

      console.log("WODS: Attempting to get user location for distance calculation...");

      try {
          // 1. Request Location Permission
          let { status } = await Location.requestForegroundPermissionsAsync();
          if (status !== 'granted') {
              console.warn('WODS: Location permission denied for distance calculation.');
               // Update state for all locations with permission error
               const errorInfo = new Map<number, { distanceKm: number | null; error: string | null; isLoading: boolean }>();
               projectLocs.forEach((_, index) => {
                    errorInfo.set(index, { distanceKm: null, error: 'Permission needed to calculate distance', isLoading: false });
               });
               setLocationDistanceInfo(errorInfo);
              return; // Stop if permission denied
          }

          // 2. Get User Current Location
          let userLocation: Location.LocationObject | null = null;
          try {
             userLocation = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced, mayShowUserSettingsDialog: true }); // Balanced accuracy is often sufficient for distance
             if (!userLocation || !userLocation.coords) {
                   throw new Error("Could not get current location coordinates.");
             }
          } catch (getLocationError) {
              console.error("WODS: Error getting user location for distance:", getLocationError);
              // Update state for all locations with location fetch error
              const errorInfo = new Map<number, { distanceKm: number | null; error: string | null; isLoading: boolean }>();
              projectLocs.forEach((_, index) => {
                   errorInfo.set(index, { distanceKm: null, error: `Location error: ${getLocationError instanceof Error ? getLocationError.message : 'Unknown'}`, isLoading: false });
              Info.set(index, { distanceKm: null, error: 'Location error', isLoading: false }); // Simplified error message for UI
              });
              setLocationDistanceInfo(errorInfo);
              return; // Exit if location fetch fails
          }

          const userLat = userLocation.coords.latitude;
          const userLon = userLocation.coords.longitude;

          console.log(`WODS: User location obtained for distance: Lat ${userLat}, Lon ${userLon}`);

          // 3. Calculate Distance for Each Project Location
           const calculatedInfo = new Map<number, { distanceKm: number | null; error: string | null; isLoading: boolean }>();
           projectLocs.forEach((projectLoc, index) => {
               if (typeof projectLoc?.latitude === 'number' && !isNaN(projectLoc.latitude) &&
                   typeof projectLoc?.longitude === 'number' && !isNaN(projectLoc.longitude)) {
                    try {
                        const distance = calculateHaversineDistance(userLat, userLon, projectLoc.latitude, projectLoc.longitude);
                        calculatedInfo.set(index, { distanceKm: distance, error: null, isLoading: false });
                    } catch (calcError: any) {
                         console.error(`WODS: Error calculating distance for index ${index}:`, calcError);
                        calculatedInfo.set(index, { distanceKm: null, error: 'Calculation error', isLoading: false });
                    }
               } else {
                   // This should have been caught during initialization, but double check
                   console.warn(`WODS: Skipping distance calc for index ${index} due to invalid coords:`, projectLoc);
                   calculatedInfo.set(index, { distanceKm: null, error: 'Invalid coordinates', isLoading: false });
               }
           });
           setLocationDistanceInfo(calculatedInfo);
           console.log("WODS: Distance calculation finished.");

      } catch (error: any) {
           // Catch unexpected errors
          console.error('WODS: Unexpected error in calculateAndSetDistances:', error);
           const errorInfo = new Map<number, { distanceKm: number | null; error: string | null; isLoading: boolean }>();
            projectLocs.forEach((_, index) => {
                 errorInfo.set(index, { distanceKm: null, error: `Calculation failed: ${error.message || 'Unknown'}`, isLoading: false });
            });
           setLocationDistanceInfo(errorInfo);
      }
  }, []); // Dependency changed to empty array (stable)


  // fetchProjectDetails (Dependencies corrected)
  // Now depends only on projectId and the stable callbacks it calls.
  // handleLogout is stable. fetchProjectTimeline and calculateAndSetDistances are now stable.
  const fetchProjectDetails = useCallback( async (isRetry = false) => {
    // Only set overall loading if doing a non-retry or project details are null/erroring
    if (!isRetry || !projectDetails || fetchError) {
       setIsLoading(true);
       setFetchError(null);
       // Clear dependent states as well when fetching new details
       setProjectDetails(null);
       setProjectTimeline(null);
       setIsTimelineLoading(false);
       setTimelineFetchError(null);
       setLocationDistanceInfo(new Map()); // Clear old distance info
    }

    console.log(`WODS: Fetching details PID: ${projectId} (isRetry: ${isRetry})`);
    let token: string | null = null;
    try {
        token = await SecureStore.getItemAsync(TOKEN_KEY); if (!token) { await handleLogout("Auth token not found."); return; }
        const url = API_ENDPOINTS?.PROJECT?.BY_ID ?? `${API_BASE_URL}/api/show-project-by-id`;
        const bodyData = { ProjectID: projectId.toString() };
        const response = await fetch(url , { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(bodyData) });
        if (response.status === 401 || response.status === 403) { await handleLogout(`Auth err (${response.status}) details.`); return; }
        if (response.status === 404) throw new Error(`Project ID ${projectId} not found.`);
        let responseText = ""; try { responseText = await response.text(); } catch (readError) { if (!response.ok) throw new Error(`HTTP ${response.status}. Failed read.`); console.error("WODS: Err read response text:", readError); throw new Error("Failed read response."); }
        if (!response.ok) { let apiMsg = `Request failed (${response.status}).`; try { const errJson = JSON.parse(responseText); if (errJson.message && errJson.message.length < 100 && !errJson.message.toLowerCase().includes('sql') && !errJson.message.toLowerCase().includes('ex')) apiMsg = errJson.message; } catch { /* ignore */ } throw new Error(apiMsg); }
        let parsed: any; try { parsed = JSON.parse(responseText); } catch (jsonError) { console.error("WODS: Invalid JSON details:", responseText); throw new Error("Invalid data format."); }
        if ( parsed.status === 0 && parsed.data && typeof parsed.data === "object" && !Array.isArray(parsed.data) ) {
            const apiData = parsed.data;
             let nodalOfficers: NodalOfficer[] = []; if (Array.isArray(apiData.nodalOfficers)) { nodalOfficers = apiData.nodalOfficers.map((o: any) => ({ id: o.userId, name: o.userFullName || o.userName || 'Unknown', designation: o.designation || undefined })).filter((o: NodalOfficer) => o.id !== undefined && o.name); }
             let locations: LocationPoint[] = []; if (Array.isArray(apiData.locationData)) { locations = apiData.locationData.map((loc: any) => { const lat = typeof loc.latitude === 'string' ? parseFloat(loc.latitude) : loc.latitude; const lon = typeof loc.longitude === 'string' ? parseFloat(loc.longitude) : loc.longitude; if (typeof lat === 'number' && !isNaN(lat) && typeof lon === 'number' && !isNaN(lon)) return { latitude: lat, longitude: lon, description: loc.projectLocation || undefined }; console.warn(`WODS: Invalid loc skipped:`, loc); return null; }).filter((l): l is LocationPoint => l !== null); }
             const details: ProjectDetail = { projectID: apiData.projectID, projectDistrictID: apiData.projectDistrictID, projectDeparmentID: apiData.projectDeparmentID, projectStatus: apiData.projectStatus, projectName: apiData.projectName || null, projectAmount: apiData.projectAmount || null, natureofWork: apiData.natureofWork || null, projectDescription: apiData.projectDescription || null, projectStartDate: apiData.projectStartDate || null, projectEndDate: apiData.projectEndDate || null, sourceofFund: apiData.sourceofFund || null, projectExpectedCompletionDate: apiData.projectExpectedCompletionDate || null, DefectLiabilityPeriod: apiData.DefectLiabilityPeriod || null, step: apiData.step ?? null, scheme: apiData.scheme || undefined, assignedTo: apiData.assignedTo || undefined, priority: apiData.priority || undefined, category: apiData.category || undefined, nodalOfficers: nodalOfficers.length > 0 ? nodalOfficers : undefined, locationData: locations.length > 0 ? locations : undefined, tasks: undefined, };
            if (details.projectID === undefined || details.projectStatus === undefined) { console.error("WODS: Incomplete core data.", apiData); throw new Error("Essential info missing."); }
            if (projectStatusMap[details.projectStatus] === undefined) console.warn(`WODS: Unknown status code: ${details.projectStatus}`);
            if (Platform.OS !== "web") LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
            console.log("WODS: Project details fetched successfully.");
            setProjectDetails(details);
            setFetchError(null); // Clear any previous fetch errors on success
            // fetchProjectTimeline and calculateAndSetDistances will now be triggered by a separate effect that watches projectDetails
        } else if (parsed.status === 0 && (!parsed.data || typeof parsed.data !== "object")) { console.error("WODS: API status 0, data invalid.", parsed); throw new Error(`Project data missing/invalid format.`); }
        else { const userErr = (parsed.message && parsed.message.length < 100 && !parsed.message.toLowerCase().includes('sql') && !parsed.message.toLowerCase().includes('ex')) ? parsed.message : "API issue loading project."; throw new Error(userErr); }
    } catch (err) { console.error("WODS: Fetch details error:", err); const errorMsg = err instanceof Error ? err.message : "Unknown project fetch error."; setFetchError(errorMsg); setProjectDetails(null); setProjectTimeline(null); setIsTimelineLoading(false); setTimelineFetchError(null); setLocationDistanceInfo(new Map()); } // Clear dependent states and distances on fetch error
    finally { console.log("WODS: Details fetch finished."); setIsLoading(false); }
  }, [projectId, handleLogout]); // Dependencies changed: projectId + stable callbacks


  // --- EFFECT 1: Initial Fetch & Project ID Change ---
  // Runs on mount AND when projectId changes.
  // Calls fetchProjectDetails, which manages its own loading/error states.
  useEffect(() => {
      console.log("WODS: [Effect 1] Initial fetch effect triggered.");
      fetchProjectDetails(); // Call the memoized fetch function
  }, [projectId, fetchProjectDetails]); // Dependency on projectId and the fetch callback


  // --- EFFECT 2: Trigger Post-Details Fetches/Calcs ---
  // Runs only when projectDetails changes (and is not null).
  // Triggers timeline fetch and distance calculation using the newly available data.
  useEffect(() => {
      if (projectDetails?.projectID) {
          console.log("WODS: [Effect 2] projectDetails loaded, triggering timeline and distance fetches.");
          // Trigger timeline fetch
          fetchProjectTimeline(projectDetails.projectID);
          // Trigger distance calculation
          if(projectDetails.locationData && projectDetails.locationData.length > 0) {
              calculateAndSetDistances(projectDetails.locationData);
          } else {
              setLocationDistanceInfo(new Map()); // Ensure empty if no locations
          }
      } else {
          console.log("WODS: [Effect 2] projectDetails not loaded/available, skipping timeline/distance trigger.");
          // Ensure dependent states are clear if projectDetails become null
          setProjectTimeline(null);
          setIsTimelineLoading(false);
          setTimelineFetchError(null);
          setLocationDistanceInfo(new Map());
      }
  }, [projectDetails, fetchProjectTimeline, calculateAndSetDistances]); // Dependencies on the state and the callbacks


  // --- EFFECT 3: Refetch on Focus ---
  // Runs on mount to set up the listener AND when dependencies change.
  // Refetches main details and timeline when the screen is focused.
  useEffect(() => {
      console.log("WODS: [Effect 3] Setting up focus listener.");
      const unsubFocus = navigation.addListener('focus', () => {
          console.log('WODS: Focus event detected. Refetching...');
          // Always attempt to refetch details and timeline on focus
          // fetchProjectDetails will handle loading/error states internally
          fetchProjectDetails(true); // Pass true for isRetry

          // fetchProjectTimeline will be triggered by Effect 2 if fetchProjectDetails succeeds
          // OR we can trigger it directly if projectDetails is already available
           if (projectDetails?.projectID) {
                console.log('WODS: Refetching project timeline directly on focus (details available)...');
                fetchProjectTimeline(projectDetails.projectID);
           } else {
                 console.log('WODS: Cannot refetch timeline directly on focus, project ID not available. Will wait for details fetch.');
           }
      });

      // Cleanup function for the focus listener
      return unsubFocus;

  // Dependencies for the focus listener effect:
  // navigation: to attach/remove listener
  // fetchProjectDetails: so the listener calls the correct version of the callback
  // fetchProjectTimeline: so the listener calls the correct version of the callback
  // projectDetails: checked inside the listener to decide if direct timeline fetch is possible
  // fetchError: checked inside the listener (though fetchProjectDetails handles it) - added for completeness
  }, [navigation, fetchProjectDetails, fetchProjectTimeline, projectDetails, fetchError]);


  // Animation Effect (Already Present)
  useEffect(() => {
      let anim: Animated.CompositeAnimation | null = null;
      if (isLoading && !projectDetails) { console.log("WODS: Start loading anim."); fadeAnim.setValue(0.5); anim = Animated.loop( Animated.sequence([ Animated.timing(fadeAnim, { toValue: 1, duration: 800, easing: Easing.inOut(Easing.ease), useNativeDriver: true }), Animated.timing(fadeAnim, { toValue: 0.5, duration: 800, easing: Easing.inOut(Easing.ease), useNativeDriver: true }), ]) ); anim.start(); }
      else { console.log("WODS: Stop anim."); fadeAnim.stopAnimation(() => { if (!isLoading) { fadeAnim.setValue(1); } }); if (!isLoading) { fadeAnim.setValue(1); } }
      return () => { if (anim) { console.log("WODS: Cleanup anim."); anim.stop(); } fadeAnim.stopAnimation(); };
  }, [isLoading, projectDetails, fadeAnim]);


  // Event Handlers (Already Present)
  const handleCompleteTask = useCallback( (taskId: string): void => { console.log(`Complete task: ${taskId} (NI)`); Alert.alert("Not Implemented", "Task completion unavailable."); }, []);
  const navigateToAddUpdate = useCallback(() => { if (projectDetails) { navigation.navigate('AddFieldUpdate', { projectId: projectDetails.projectID, projectName: projectDetails.projectName || 'Untitled', projectDescription: projectDetails.projectDescription, projectStep: projectDetails.step, }); } else { Alert.alert("Error", "Details not loaded."); console.error("WODS: navigateToAddUpdate without details."); } }, [navigation, projectDetails]);

  // handleOpenMap function (Already Present)
  const handleOpenMap = useCallback(async (latitude: number, longitude: number, label?: string) => {
      setIsGettingUserLocationForMap(true);
      console.log(`WODS: Attempting to get user location for navigation to Lat: ${latitude}, Lon: ${longitude}`);
      try {
          let { status } = await Location.requestForegroundPermissionsAsync();
          if (status !== 'granted') {
              Alert.alert("Permission Required","Please grant location access to show navigation from your current location."); return;
          }
          let userLocation: Location.LocationObject | null = null;
          try {
             userLocation = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High, timeout: 10000 });
             if (!userLocation || !userLocation.coords) {
                 console.warn("WODS: High accuracy failed, trying medium.");
                 userLocation = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Medium, timeout: 10000 });
             }
              if (!userLocation || !userLocation.coords) { throw new Error("Could not get current location coordinates."); }
          } catch (getLocationError) {
              console.error("WODS: Error getting user location for map:", getLocationError);
              Alert.alert("Location Error",`Could not get your current location: ${getLocationError instanceof Error ? getLocationError.message : ''}`.trim()); return;
          }

          const userLat = userLocation.coords.latitude;
          const userLon = userLocation.coords.longitude;
          const destLatLng = `${latitude},${longitude}`;
          const originLatLng = `${userLat},${userLon}`;
          // Note: encodeURIComponent might not be strictly necessary for lat/lon but is good practice for labels
          // const encodedDestLabel = encodeURIComponent(label || projectDetails?.projectName || 'Destination'); // Label isn't used in this Google Maps URL structure

          const googleMapsUrl = `https://www.google.com/maps/dir/?api=1&origin=${originLatLng}&destination=${destLatLng}&travelmode=driving`;

          let opened = false;
          try {
              const canOpenGoogle = await Linking.canOpenURL(googleMapsUrl);
              if (canOpenGoogle) { await Linking.openURL(googleMapsUrl); opened = true; }
          } catch (e) { console.error("WODS: Error opening Google Maps URL:", e); }

          if (!opened && Platform.OS === 'ios') {
               // Fallback to native maps on iOS
               const nativeSchemeUrl = `maps://?saddr=${originLatLng}&daddr=${destLatLng}`;
               try {
                    const canOpenNative = await Linking.canOpenURL(nativeSchemeUrl);
                    if (canOpenNative) { await Linking.openURL(nativeSchemeUrl); opened = true; }
               } catch (e) { console.error("WODS: Error opening native maps URL:", e); }
          }
          if (!opened) { Alert.alert("Cannot Open Map","Could not open a maps application to show directions."); }

      } catch (error: any) {
          console.error('WODS: Unexpected error in handleOpenMap:', error);
          if (!error.message?.includes("Permission") && !error.message?.includes("Could not get current location")) {
              Alert.alert("Map Error", `An error occurred: ${error.message || 'Unknown error'}`);
          }
      } finally {
          setIsGettingUserLocationForMap(false);
      }
  }, [projectDetails?.projectName]); // Dependency on projectDetails.projectName for label

  const onDismissSnackbar = () => setSnackbarVisible(false);

  // --- Render Logic ---
  // Button visibility: Visible if user type is loaded, project details are loaded,
  // AND project status is NOT completed AND project status is NOT on hold.
  // Now correctly handles the case where user type is 50 but loaded.
  const showFieldSurveyButton = !isUserTypeLoading
                                 && projectDetails
                                 && projectDetails.projectStatus !== COMPLETED_PROJECT_STATUS_CODE
                                 && projectDetails.projectStatus !== ON_HOLD_PROJECT_STATUS_CODE;

   // Determine the button text based on user type
   const buttonText = userTypeId === TYPE_50_VALUE ? "Flag an issue (optional)" : "Field Survey Update";
   // Determine the button icon based on user type
   const buttonIcon = userTypeId === TYPE_50_VALUE ? "flag-outline" : "camera-plus-outline";


  console.log(`WODS: Rendering main content. Status: ${projectDetails?.projectStatus} (${getProjectStatusString(projectDetails?.projectStatus)}). UserType: ${userTypeId}. Show Button: ${showFieldSurveyButton}. Button Text: "${buttonText}"`);


  // === Loading State ===
  // Show loading screen while fetching main details OR user type
  if ((isLoading && !projectDetails) || isUserTypeLoading) {
    return (
        <GestureHandlerRootView style={styles.flexOne}>
            <StatusBar style="light" backgroundColor={DEFAULT_NAV_BAR_COLOR} />
            <View style={[styles.flexOne, styles.loadingBackground]}>
                <Appbar.Header elevated={false} style={[styles.appbar, styles.loadingAppbar]}><Appbar.BackAction onPress={() => navigation.goBack()} color={'#FFFFFF'} disabled={true} /><Appbar.Content title="Loading Details..." titleStyle={[styles.appbarTitle, { color: '#FFFFFF', textAlign: 'center' }]} style={styles.appbarContentCentered}/><View style={styles.appbarActionPlaceholder} /></Appbar.Header>
                <View style={styles.loadingContentContainer}>
                    <MaterialCommunityIcons name="file-document-edit-outline" size={60} color={'#FFFFFF80'} style={styles.loadingIcon} />
                    <ActivityIndicator animating={true} color={'#FFFFFF'} size="large" style={styles.loadingIndicatorEnhanced} />
                    <Animated.View style={{ opacity: fadeAnim }}><Text style={[styles.loadingTextEnhanced, { color: '#FFFFFF' }]}>{isUserTypeLoading ? "Loading user settings..." : "Fetching project data..."}</Text><Text style={[styles.loadingSubText, { color: '#FFFFFFB3' }]}>Please wait</Text></Animated.View>
                </View>
            </View>
        </GestureHandlerRootView>
    );
  }

  // === Fetch Error State (Already Present) ===
  if (fetchError && !projectDetails) {
    const isAuthError = fetchError.toLowerCase().includes("authentication") || fetchError.toLowerCase().includes("session") || fetchError.toLowerCase().includes("invalid"); const isNotFoundError = fetchError.toLowerCase().includes("not found");
    return (
       <GestureHandlerRootView style={styles.flexOne}>
        <StatusBar style="dark" backgroundColor="#FFF8F8" />
         <View style={[styles.flexOne, styles.errorBackground]}>
            <Appbar.Header elevated style={[styles.appbar, { backgroundColor: '#FFFFFF' }]}><Appbar.BackAction onPress={() => navigation.goBack()} color={'#000000'} /><Appbar.Content title={isNotFoundError ? "Project Not Found" : "Error Loading"} titleStyle={[styles.appbarTitle, { color: '#000000', textAlign: 'center' }]} style={styles.appbarContentCentered} /><View style={styles.appbarActionPlaceholder} /></Appbar.Header>
            <View style={styles.centeredContent}><MaterialCommunityIcons name={isNotFoundError ? "file-question-outline" : "alert-circle-outline"} size={60} color={isNotFoundError ? '#888888' : '#D32F2F'} style={styles.errorIcon} /><Text style={isNotFoundError ? styles.errorTitleNotFound : styles.errorTitle}> {isNotFoundError ? "Project Not Found" : "Failed to Load Project Details"} </Text><Text style={styles.errorDetailsText}>{fetchError}</Text>{!isAuthError && !isNotFoundError && ( <Button mode="contained" onPress={() => fetchProjectDetails(true)} style={styles.retryButton} labelStyle={{ color: '#FFFFFF' }} buttonColor={'#161179'} icon="refresh" > Retry </Button> )}<Button mode="text" onPress={() => navigation.goBack()} style={styles.goBackButton} textColor={'#161179'} > Go Back </Button></View>
         </View>
       </GestureHandlerRootView>
    );
  }

  // === Project Details Unavailable Fallback (Already Present) ===
  // This state should ideally not be reached if loading and error states are handled.
  // Keeping it as a safety fallback.
  if (!projectDetails && !isLoading && !fetchError) {
    console.warn("WODS: Rendering 'Details Unavailable' state (fallback).");
    return (
       <GestureHandlerRootView style={styles.flexOne}>
         <StatusBar style="dark" backgroundColor="#FFFFFF" />
         <View style={[styles.flexOne, {backgroundColor: '#FFFFFF'}]}><Appbar.Header elevated style={[styles.appbar, { backgroundColor: '#FFFFFF' }]}><Appbar.BackAction onPress={() => navigation.goBack()} color={'#000000'} /><Appbar.Content title="Project Unavailable" titleStyle={[styles.appbarTitle, { color: '#000000', textAlign: 'center' }]} style={styles.appbarContentCentered} /><View style={styles.appbarActionPlaceholder} /></Appbar.Header><View style={styles.centeredContent}><MaterialCommunityIcons name="file-cancel-outline" size={60} color={'#888888'} style={styles.errorIcon} /><Text style={styles.errorTitleNotFound}>Project Details Not Available</Text><Text style={styles.errorDetailsText}> Could not load details for Project ID: {projectId}. </Text><Button mode="text" onPress={() => navigation.goBack()} style={styles.goBackButton} textColor={'#161179'} > Go Back </Button></View></View>
       </GestureHandlerRootView>
    );
  }

  // === Critical Render Guard (Already Present) ===
  // This should ideally not be reached if the states are managed correctly
  if (!projectDetails) {
    console.error("!!! WODS CRITICAL RENDER ERROR: Project details missing after loading state. PID:", projectId); return ( <GestureHandlerRootView style={styles.flexOne}><View style={[styles.flexOne, styles.centeredContent, {backgroundColor: '#FFF8F8'}]}><Text>An unexpected error occurred rendering project details.</Text><Button mode="outlined" onPress={() => navigation.goBack()} style={{marginTop: 20}}>Go Back</Button></View></GestureHandlerRootView> );
  }


  // --- Main Content Variables ---
  const statusString = getProjectStatusString(projectDetails.projectStatus);
  const statusColor = newStatusColors[statusString] || newStatusColors['Unknown'];
  const hasLocation = projectDetails.locationData && projectDetails.locationData.length > 0;
  const hasNodalOfficers = projectDetails.nodalOfficers && projectDetails.nodalOfficers.length > 0;
  const hasTasks = projectDetails.tasks && projectDetails.tasks.length > 0;
  const hasDescription = projectDetails.projectDescription && projectDetails.projectDescription.trim().length > 0;
  const hasTimelineData = projectTimeline !== null && projectTimeline.length > 0;


  // --- Main Return JSX for Content Display ---
  return (
    <GestureHandlerRootView style={styles.flexOne}>
        <StatusBar style="light" backgroundColor={DEFAULT_NAV_BAR_COLOR} />
        <View style={styles.mainContentContainer}>
            {/* App Bar */}
            <Appbar.Header elevated style={[styles.appbar, styles.standardAppbar]}>
                <Appbar.BackAction onPress={() => navigation.goBack()} color={'#FFFFFF'} />
                <Appbar.Content title={projectDetails.projectName || "Untitled Project"} titleNumberOfLines={1} titleStyle={styles.appbarTitle} style={styles.appbarContentCentered} />
                {/* Show loader if any background async task is happening */}
                {(isLoading || isTimelineLoading || isGettingUserLocationForMap || isUserTypeLoading) && <ActivityIndicator animating={true} color="#FFFFFF" style={styles.appbarActivityIndicator} size="small"/>}
                 {/* Show placeholder if no background task */}
                {!(isLoading || isTimelineLoading || isGettingUserLocationForMap || isUserTypeLoading) && <View style={styles.appbarActionPlaceholder} />}
            </Appbar.Header>

            {/* Scrollable Content */}
             <ScrollView style={styles.scrollView} contentContainerStyle={styles.scrollContentContainer} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={true} bounces={true}>
                {/* Primary Info Card */}
                <LinearGradient colors={['#1A237E', '#0C0950']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.primaryInfoCardGradient}>
                    <View style={styles.gradientCardContent}><Text style={styles.primaryInfoProjectNameGradient} selectable> {projectDetails.projectName || "Untitled Project"} </Text></View>
                </LinearGradient>

                {/* Description & Details Card */}
                <Surface style={styles.card} elevation={1}>
                  <View style={styles.cardContentPadding}>
                    <View style={styles.sectionHeader}><MaterialCommunityIcons name="clipboard-text-outline" size={22} color={'#161179'} /><Text style={styles.sectionTitle}>Project Overview & Details</Text></View>
                    {hasDescription && ( <> <View style={styles.descriptionContainer}> <Text style={styles.descriptionText} selectable> {projectDetails.projectDescription} </Text> </View> <Divider style={styles.cardDividerThin} /> </> )}
                    <View style={styles.detailsGrid}>
                        {projectDetails.projectStartDate && ( <List.Item title={formatDate(projectDetails.projectStartDate)} description="Start Date" titleStyle={[styles.detailListTitle, { fontWeight: 'bold' }]} descriptionStyle={styles.detailListDescription} style={styles.detailListItem} left={props => <List.Icon {...props} icon="calendar-start" color="#161179" style={styles.detailListIcon} />} /> )}
                        {projectDetails.projectExpectedCompletionDate && ( <List.Item title={formatDate(projectDetails.projectExpectedCompletionDate)} description="Expected Completion" titleStyle={[styles.detailListTitle, { fontWeight: 'bold' }]} descriptionStyle={styles.detailListDescription} style={styles.detailListItem} left={props => <List.Icon {...props} icon="calendar-clock-outline" color="#161179" style={styles.detailListIcon} />} /> )}
                        {projectDetails.projectEndDate && ( <List.Item title={formatDate(projectDetails.projectEndDate)} description="Actual Completion" titleStyle={[styles.detailListTitle, { color: '#388E3C' }]} descriptionStyle={styles.detailListDescription} style={styles.detailListItem} left={props => <List.Icon {...props} icon="calendar-check-outline" color="#388E3C" style={styles.detailListIcon} />} /> )}
                        {(projectDetails.projectStartDate || projectDetails.projectExpectedCompletionDate || projectDetails.projectEndDate || projectDetails.DefectLiabilityPeriod) && (projectDetails.category || projectDetails.priority || projectDetails.scheme || projectDetails.departmentName || projectDetails.projectType || projectDetails.natureofWork || projectDetails.sourceofFund) && <Divider style={styles.detailSectionDivider} />}
                        {projectDetails.projectType && ( <List.Item title={projectDetails.projectType} description="Project Type" titleStyle={[styles.detailListTitle, { fontWeight: 'bold' }]} descriptionStyle={styles.detailListDescription} style={styles.detailListItem} left={props => <List.Icon {...props} icon="wrench-outline" color="#161179" style={styles.detailListIcon} />} /> )}
                        {projectDetails.natureofWork && ( <List.Item title={projectDetails.natureofWork} description="Nature of Work" titleStyle={[styles.detailListTitle, { fontWeight: 'bold' }]} descriptionStyle={styles.detailListDescription} style={styles.detailListItem} left={props => <List.Icon {...props} icon="briefcase-outline" color="#161179" style={styles.detailListIcon} />} /> )}
                        {projectDetails.departmentName && ( <List.Item title={projectDetails.departmentName} description="Department" titleStyle={styles.detailListTitle} descriptionStyle={styles.detailListDescription} style={styles.detailListItem} left={props => <List.Icon {...props} icon="domain" color="#161179" style={styles.detailListIcon} />} /> )}
                        {projectDetails.category && ( <List.Item title={projectDetails.category} description="Category" titleStyle={styles.detailListTitle} descriptionStyle={styles.detailListDescription} style={styles.detailListItem} left={props => <List.Icon {...props} icon="tag-outline" color="#161179" style={styles.detailListIcon} />} /> )}
                        {projectDetails.priority && ( <List.Item title={projectDetails.priority} description="Priority" titleStyle={styles.detailListTitle} descriptionStyle={styles.detailListDescription} style={styles.detailListItem} left={props => <List.Icon {...props} icon={projectDetails.priority?.toLowerCase() === 'high' ? "alert-circle" : projectDetails.priority?.toLowerCase() === 'medium' ? "information" : "arrow-down-circle-outline"} color={projectDetails.priority?.toLowerCase() === 'high' ? '#D32F2F' : projectDetails.priority?.toLowerCase() === 'medium' ? '#FFA000' : '#161179'} style={styles.detailListIcon} />} /> )}
                        {projectDetails.scheme && ( <List.Item title={projectDetails.scheme} description="Scheme" titleStyle={styles.detailListTitle} descriptionStyle={styles.detailListDescription} style={styles.detailListItem} left={props => <List.Icon {...props} icon="chart-donut-variant" color="#161179" style={styles.detailListIcon} />} /> )}
                        {projectDetails.sourceofFund && ( <List.Item title={projectDetails.sourceofFund} description="Source of Fund" titleStyle={styles.detailListTitle} descriptionStyle={styles.detailListDescription} style={styles.detailListItem} left={props => <List.Icon {...props} icon="cash-multiple" color="#161179" style={styles.detailListIcon} />} /> )}
                    </View>
                    {hasNodalOfficers && ( <> {(projectDetails.projectStartDate || projectDetails.projectExpectedCompletionDate || projectDetails.projectEndDate || projectDetails.DefectLiabilityPeriod || projectDetails.category || projectDetails.priority || projectDetails.scheme || projectDetails.departmentName || projectDetails.projectType || projectDetails.natureofWork || projectDetails.sourceofFund) && <Divider style={styles.cardDividerThin} />} <Text style={styles.subSectionTitle}>Nodal Officer(s)</Text> {projectDetails.nodalOfficers?.map(officer => ( <List.Item key={officer.id} title={officer.name}  titleStyle={styles.nodalOfficerTitle} descriptionStyle={styles.nodalOfficerDescription} style={styles.nodalOfficerItem} left={props => <List.Icon {...props} icon="account-tie-outline" color="#161179" style={styles.detailListIcon} />} /> ))} </> )}
                  </View>
                </Surface>

                 {/* Tasks Card (Conditional) */}
                 {hasTasks && ( <Surface style={styles.card} elevation={1}> <View style={styles.cardContentPadding}> <View style={styles.sectionHeader}> <MaterialCommunityIcons name="format-list-checks" size={22} color={'#161179'} /> <Text style={styles.sectionTitle}> Tasks ({projectDetails.tasks?.filter(t => t.completed).length ?? 0}/{projectDetails.tasks?.length ?? 0}) </Text> </View> {projectDetails.tasks?.map((task) => ( <List.Item key={task.id} title={task.title} titleStyle={[styles.taskTitle, task.completed && styles.taskTitleCompleted]} titleNumberOfLines={2} description={`Status: ${task.completed ? "Completed" : "Pending"}`} descriptionStyle={styles.taskDescription} left={(props) => ( <List.Icon {...props} icon={task.completed ? "checkbox-marked-circle" : "checkbox-blank-circle-outline"} color={task.completed ? '#388E3C' : '#161179'} /> )} right={(props) => !task.completed && ( <Button mode="text" onPress={() => handleCompleteTask(task.id)} textColor={'#161179'} compact style={styles.taskCompleteButton} > Mark Done </Button> )} style={styles.taskItem} rippleColor={'#16117920'} /> ))} </View> </Surface> )}

                 {/* Location Card (Conditional) */}
                 {hasLocation && (
                    <Surface style={styles.card} elevation={1}>
                        <View style={styles.cardContentPadding}>
                            <View style={styles.sectionHeader}>
                                <MaterialCommunityIcons name="map-marker-radius-outline" size={22} color={'#161179'} />
                                <Text style={styles.sectionTitle}>Project Location(s)</Text>
                            </View>
                            <View style={styles.locationTextContainer}>
                                {projectDetails.locationData?.map((loc, index) => {
                                     const distanceInfo = locationDistanceInfo.get(index); // Get distance info for this location index

                                     // --- FIX START: Explicitly check if distanceInfo exists before accessing properties ---
                                     const distanceText = distanceInfo === undefined // Check if the entry exists in the map
                                                          ? 'Distance N/A'
                                                          : distanceInfo.isLoading ? 'Calculating distance...'
                                                          : distanceInfo.error ? `Distance error: ${distanceInfo.error}`
                                                          : distanceInfo.distanceKm !== null ? formatDistance(distanceInfo.distanceKm)
                                                          : 'Distance N/A';
                                     // --- FIX END ---


                                    return (
                                    <View key={`loc-${loc.latitude}-${loc.longitude}-${index}`} style={styles.locationItem}>
                                        <View style={styles.locationInfo}>
                                            {loc.description && (
                                                <Text style={styles.locationDescription} selectable>
                                                    {loc.description}
                                                </Text>
                                            )}
                                             {/* Display Distance Text */}
                                             <Text style={styles.locationDistanceText}>
                                                {distanceText}
                                             </Text>
                                             
                                            
                                        </View>
                                        <Button
                                            icon={({ size, color }) => ( isGettingUserLocationForMap
                                                ? <ActivityIndicator size="small" color={color} />
                                                : <MaterialCommunityIcons name="map-marker-outline" size={size * 0.9} color={'#161179'} />
                                            )}
                                            mode="contained-tonal"
                                            onPress={() => handleOpenMap(loc.latitude, loc.longitude, loc.description || projectDetails.projectName || `Location ${index + 1}`)}
                                            style={styles.openMapButton}
                                            labelStyle={styles.openMapButtonLabel}
                                            compact
                                            disabled={isGettingUserLocationForMap}
                                        >
                                            {isGettingUserLocationForMap ? '' : 'Map'}
                                        </Button>
                                    </View>
                                )})}
                            </View>
                        </View>
                    </Surface>
                 )}
                 {/* Project Timeline Card */}
                 <Surface style={[styles.card, styles.timelineCard]} elevation={1}>
                    <List.Accordion title="Project Timeline (latest on top)" id="timeline-accordion" expanded={timelineExpanded} onPress={() => { LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut); setTimelineExpanded(!timelineExpanded); }} style={styles.timelineAccordion} titleStyle={styles.timelineAccordionTitle} left={props => <List.Icon {...props} icon="history" color={'#161179'} style={styles.timelineAccordionIcon} />} right={props => ( isTimelineLoading ? <ActivityIndicator size="small" color={'#161179'} style={{ marginRight: 16 }} /> : <List.Icon {...props} icon={timelineExpanded ? "chevron-up" : "chevron-down"} style={{marginRight: 8}}/> )}>
                        <View style={styles.timelineContentArea}>
                            {isTimelineLoading && ( <View style={styles.timelinePlaceholder}><ActivityIndicator animating={true} color="#161179" size="small" /><Text style={styles.timelinePlaceholderText}>Loading timeline...</Text></View> )}
                            {!isTimelineLoading && timelineFetchError && ( <View style={styles.timelinePlaceholder}><MaterialCommunityIcons name="cloud-off-outline" size={24} color="#888888"  /></View> )}
                            {!isTimelineLoading && !timelineFetchError && projectTimeline !== null && projectTimeline.length === 0 && ( <View style={styles.timelinePlaceholder}><MaterialCommunityIcons name="information-outline" size={24} color="#666" style={{ marginRight: 5 }} /><Text style={styles.timelinePlaceholderText}>No timeline history available.</Text></View> )}
                            {!isTimelineLoading && !timelineFetchError && hasTimelineData && (
                                <View style={styles.timelineContainer}>
                                    {projectTimeline?.map((log, index) => {
                                        const isFirst = index === 0; const isLast = index === projectTimeline.length - 1;
                                        const logStatusColor = log.projectStatusID !== undefined && projectStatusMap[log.projectStatusID]
                                            ? newStatusColors[projectStatusMap[log.projectStatusID]] || newStatusColors['Unknown']
                                            : '#161179';

                                        return (
                                            <View key={log.projectStatuslogID} style={styles.timelineItemModern}>
                                                <View style={styles.timelineIconLineContainer}>{!isFirst && <View style={[styles.timelineLine, styles.timelineLineTop]} />}<View style={styles.timelineIconWrapper}><MaterialCommunityIcons name="circle-slice-8" size={16} color={logStatusColor} style={styles.timelineNodeIcon} /></View>{!isLast && <View style={[styles.timelineLine, styles.timelineLineBottom]} />}</View>
                                                <View style={styles.timelineContentModern}><Text style={styles.timelineStateModern} selectable>{log.projectState || "Status Update"}</Text>{log.Remarks && log.Remarks.trim() !== "" && (<Text style={styles.timelineRemarksModern} selectable>{log.Remarks}</Text>)}{log.userFullName && log.userFullName.trim() !== "" && (<Text style={styles.timelineUpdatedBy} selectable><Text style={styles.timelineUpdatedByLabel}>By: </Text>{log.userFullName}</Text>)}<Text style={styles.timelineDateModern}>{formatDateTime(log.CreatedOn)}</Text></View>
                                            </View>
                                        );
                                    })}
                                </View>
                             )}
                        </View>
                    </List.Accordion>
                 </Surface>

                 {/* Keep some padding inside the ScrollView at the very bottom */}
                 <View style={{ height: 12 }} />

            </ScrollView>

            {/* --- Fixed Bottom Button Area (Conditionally Rendered) --- */}
            {/* Button is only shown if showFieldSurveyButton is true */}
            {showFieldSurveyButton && (
                <SafeAreaView edges={['bottom']} style={styles.bottomSafeArea}>
                    <View style={styles.bottomButtonContainer}>
                        <Button
                            mode="contained"
                            icon={buttonIcon} // Use conditional icon
                            onPress={navigateToAddUpdate}
                            style={styles.bottomFixedButton}
                            labelStyle={styles.bottomFixedButtonLabel}
                            buttonColor={'#161179'}
                            textColor={'#FFFFFF'}
                            // Button is also disabled while fetching details or user type
                            disabled={isLoading || !projectDetails || isUserTypeLoading || isTimelineLoading || isGettingUserLocationForMap} // Added timeline and map loading to disabled state
                        >
                            {buttonText} {/* Use conditional text */}
                        </Button>
                    </View>
                </SafeAreaView>
            )}
            {/* --- End Conditional Button Area --- */}

            {/* Snackbar (Already Present) */}
            <Snackbar visible={snackbarVisible} onDismiss={onDismissSnackbar} duration={Snackbar.DURATION_SHORT} action={{ label: 'Dismiss', onPress: onDismissSnackbar, textColor: '#BBDEFB' }} style={styles.snackbarStyle} >
                Field survey update recorded successfully.
            </Snackbar>
        </View>
    </GestureHandlerRootView>
  );

}; // End of Component

export default WorkOrderDetailScreen; // Export component