import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
    StyleSheet,
    View,
    FlatList,
    ActivityIndicator,
    Platform,
    StatusBar,
    Dimensions,
    ScrollView,
    Alert,
    Keyboard,
} from 'react-native';
import {
    Text,
    Appbar,
    Surface,
    Button,
    Menu,
    Divider,
    HelperText,
    Card,
    useTheme,
    TouchableRipple,
    Searchbar,
    SegmentedButtons
} from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as SecureStore from 'expo-secure-store';
import { useNavigation } from '@react-navigation/native';
import * as Location from 'expo-location';

import MapView, { Marker, LatLng, Region, UrlTile } from 'react-native-maps';

import { StackNavigationProp } from '@react-navigation/stack';
import { RootStackParamList, InspectionTabParamList } from '../types/navigation';

type InspectionDashboardNavigationProp = StackNavigationProp<
    InspectionTabParamList,
    'InspectionDashboard'
>;

// --- API Configuration ---
const API_BASE_URL = "https://wbassetmgmtservice.link";
const BOUNDARY_API_ENDPOINT = `${API_BASE_URL}/api/show-boundary-details`;
const PROJECTS_API_ENDPOINT = `${API_BASE_URL}/api/get-project-details-status-v3`;
const PROJECTS_API_ENDPOINT1 = `${API_BASE_URL}/api/get-nearest-project-location-v1'`;
const TOKEN_KEY = "authToken";

// --- Type Definitions ---
interface DropdownOption { label: string; value: number; innerBoundaryLevelId?: number; isUrban?: number; levelId?: number; }
interface Project {
    id: number;
    name: string;
    status: 'Pending' | 'Ongoing' | 'Completed' | 'Unknown';
    locationName?: string;
    latitude?: number;
    longitude?: number;
    department?: string;
    amount?: number;
    startDate?: string;
    expectedCompletionDate?: string;
}
interface BoundaryApiResponseItem { InnerBoundaryLevelID: number; InnerBoundaryID: number; InnerBoundaryName: string; }
interface BoundaryApiResponse { status: number; message: string; data: BoundaryApiResponseItem[]; }
interface ProjectApiResponseItemV3 {
    projectID: number;
    projectDistrictID: number;
    projectDistrictName: string;
    projectDeparmentID: number;
    projectName: string;
    projectAmount: number;
    natureofWork: string;
    projectDescription: string;
    projectStartDate: string | null;
    projectEndDate: string | null;
    projectExpectedCompletionDate: string | null;
    ImplementAgencyID: number;
    ImplementAgencyName: string;
    projectCreationTimeStamp: string;
    projectSubdivisionName: string;
    projectBlockName: string;
    projectGrampanchayetName: string;
    workorderNumber: string;
    projectVendorName: string;
    projectVendorContactPersonName: string;
    projectVendorContactNumber: string;
    projectVendorAddress: string;
    projectCreatedBy: number;
    subdivisionId: number;
    blockId: number;
    nodals: { assignedProjectNodalId: number; assignedProjectNodal: string; projectNodalPhoneNumber: string; }[];
    locations: { projectlocationName: string; projectlatitude: string; projectlongitude: string; }[];
    sourceofFundName: string;
    assignedProjectNodal: string | null;
    assignedProjectNodalId: number;
    projectNodalPhoneNumber: string;
    projectlocationName: string;
    projectlatitude: string;
    projectlongitude: string;
}
interface ProjectApiResponseV3 { status: number; message: string; data: ProjectApiResponseItemV3[]; }
interface MapMarkerData extends LatLng { id: number; name: string; }

// --- Constants ---
const PROJECT_STATUS_ID_FOR_FILTERS = "5";
const DEFAULT_MAP_REGION = { latitude: 22.5726, longitude: 88.3639, latitudeDelta: 2.5, longitudeDelta: 2.5, };
const OSM_TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const TAB_PROJECTS = "projects";
const TAB_ASSETS = "assets";
const MAX_BOUNDARY_FETCH_ATTEMPTS = 3;


// --- Component ---
const InspectionDashboardScreen: React.FC = () => {
    const theme = useTheme();
    const navigation = useNavigation<InspectionDashboardNavigationProp>();
    const styles = getStyles(theme);

    const APPBAR_COLOR = theme.colors.primary;

    // --- State ---
    const [selectedSubDivision, setSelectedSubDivision] = useState<DropdownOption | null>(null);
    const [selectedAreaType, setSelectedAreaType] = useState<DropdownOption | null>(null);
    const [selectedBlockMunicipality, setSelectedBlockMunicipality] = useState<DropdownOption | null>(null);
    const [selectedGpWard, setSelectedGpWard] = useState<DropdownOption | null>(null);
    const [subDivisionOptions, setSubDivisionOptions] = useState<DropdownOption[]>([]);
    const [areaTypeOptions, setAreaTypeOptions] = useState<DropdownOption[]>([]);
    const [blockMunicipalityOptions, setBlockMunicipalityOptions] = useState<DropdownOption[]>([]);
    const [gpWardOptions, setGpWardOptions] = useState<DropdownOption[]>([]);
    const [isLoadingSubDivisions, setIsLoadingSubDivisions] = useState(false);
    const [isLoadingBlockMunicipality, setIsLoadingBlockMunicipality] = useState(false);
    const [isLoadingGpWard, setIsLoadingGpWard] = useState(false);
    const [isLoadingProjects, setIsLoadingProjects] = useState(false);
    const [projectLocations, setProjectLocations] = useState<MapMarkerData[]>([]);
    const [mapRegion, setMapRegion] = useState<Region | undefined>(undefined);
    const [visibleMenu, setVisibleMenu] = useState<string | null>(null);
    const [projects, setProjects] = useState<Project[]>([]);
    const [filterError, setFilterError] = useState<string | null>(null);
    const [mapError, setMapError] = useState<string | null>(null);
    const [authToken, setAuthToken] = useState<string | null>(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [isFilterCollapsed, setIsFilterCollapsed] = useState(true); // REVAMP: Default to collapsed
    const [selectedTab, setSelectedTab] = useState<typeof TAB_PROJECTS | typeof TAB_ASSETS>(TAB_PROJECTS);
    const [userLocation, setUserLocation] = useState<LatLng | null>(null);
    const [userLocationName, setUserLocationName] = useState<string | null>(null);
    const [isGettingUserLocation, setIsGettingUserLocation] = useState(false);
    const [userLocationFetchAttempted, setUserLocationFetchAttempted] = useState(false);
    const initialHardcodedFetchDone = useRef(false);
    const [sessionExpired, setSessionExpired] = useState(false);
    const [boundaryFetchAttempts, setBoundaryFetchAttempts] = useState(0);
    const [boundaryFetchFatal, setBoundaryFetchFatal] = useState(false);

    // --- Memoized Filtered Projects ---
    const filteredProjects = useMemo(() => {
        if (!searchQuery) return projects;
        const lowerCaseQuery = searchQuery.toLowerCase();
        return projects.filter(project =>
            (project.name?.toLowerCase().includes(lowerCaseQuery)) ||
            (project.department?.toLowerCase().includes(lowerCaseQuery)) ||
            (project.locationName?.toLowerCase().includes(lowerCaseQuery)) ||
            (project.id.toString().includes(lowerCaseQuery))
        );
    }, [projects, searchQuery]);

    // --- Determine the currently most specific selected boundary ---
    const getSelectedBoundary = useCallback(() => {
         if (selectedGpWard) return selectedGpWard;
         if (selectedBlockMunicipality) return selectedBlockMunicipality;
         if (selectedSubDivision) return selectedSubDivision;
         return null;
    }, [selectedGpWard, selectedBlockMunicipality, selectedSubDivision]);
    const selectedBoundary = getSelectedBoundary();

    // --- Populate Area Type Options ---
    useEffect(() => {
        setAreaTypeOptions([
             { label: 'Block (Rural)', value: 0, isUrban: 0 },
             { label: 'Municipality (Urban)', value: 1, isUrban: 1 }
        ]);
    }, []);


    // --- Logout Handler ---
    const handleLogout = useCallback(async () => {
        console.log("Logout initiated...");
        setAuthToken(null);
        try { await SecureStore.deleteItemAsync(TOKEN_KEY); } catch (error) { console.error("Failed to delete auth token:", error); }
        navigation.reset({ index: 0, routes: [{ name: 'Login' as never }] });
    }, [navigation]);

    // --- Fetch Auth Token ---
    useEffect(() => {
        const getToken = async () => {
            try {
                const token = await SecureStore.getItemAsync(TOKEN_KEY);
                if (!token) setSessionExpired(true); else setAuthToken(token);
            } catch (error) {
                setSessionExpired(true);
            }
        };
        getToken();
    }, []);

    // --- Centralized API Call Logic ---
    const makeApiCall = useCallback(async (url: string, method: string, body: any | null) => {
        if (!authToken) { setSessionExpired(true); throw new Error("Auth token missing."); }
        const headers = { 'Content-Type': 'application/json', 'Authorization': `Bearer ${authToken}`, 'Accept': 'application/json' };
        try {
            const response = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : null });
            if (response.status === 401 || response.status === 403) { setSessionExpired(true); throw new Error(`Auth failed (${response.status})`); }
            const responseText = await response.text();
             if (!response.ok) {
                 let errorMsg = `API HTTP Error (${response.status})`;
                 try { const errorResult = JSON.parse(responseText); errorMsg = errorResult.message || errorMsg; } catch (e) { /* ignore */ }
                 throw new Error(errorMsg);
             }
            const result = JSON.parse(responseText);
            if (result.status !== 0) {
                 if (result.status === 1 && result.data && Array.isArray(result.data) && result.data.length === 0) {
                      return { status: 0, message: result.message, data: [] };
                 }
                 throw new Error(result.message || `API Error (Status ${result.status})`);
            }
            if (!result.data || !Array.isArray(result.data)) {
                if (result.message?.toLowerCase().includes("no")) { return { status: 0, message: result.message, data: [] }; }
                throw new Error("API returned unexpected data format.");
            }
            return result;
        } catch (error: any) { console.error(`Error during API call to ${url}:`, error); throw error; }
    }, [authToken]);

    // --- Fetch Boundary Data (used for filters) ---
    const fetchBoundaryData = useCallback( async (levelId: string | number, boundaryId: string | number, isUrban: string | number): Promise<DropdownOption[]> => {
        if (boundaryFetchFatal) return [];
        if (!authToken) return [];
        try {
            const result: BoundaryApiResponse = await makeApiCall(BOUNDARY_API_ENDPOINT, "POST", { BoundaryLevelID: String(levelId), BoundaryID: String(boundaryId), IsUrban: String(isUrban) });
            setBoundaryFetchAttempts(0);
            return result.data.map((item) => ({ label: item.InnerBoundaryName, value: item.InnerBoundaryID, levelId: item.InnerBoundaryLevelID }));
        } catch (error: any) {
            setBoundaryFetchAttempts((prev) => {
                const next = prev + 1;
                if (next >= MAX_BOUNDARY_FETCH_ATTEMPTS) setBoundaryFetchFatal(true);
                return next;
            });
            throw error;
        }
    }, [authToken, makeApiCall, boundaryFetchFatal]);

    // --- Fetch Projects and Locations based on Selected Filter and Tab ---
    const fetchProjectsByFilter = useCallback(async () => {
        const selected = getSelectedBoundary();
        if (!selected?.value || typeof selected.levelId === 'undefined') {
             setProjects([]); setProjectLocations([]); setMapRegion(userLocation ? undefined : DEFAULT_MAP_REGION);
             return;
        }
        if (!authToken) { setFilterError("Authentication error."); return; }

        const { value: boundaryId, levelId: boundaryLevelId, label: boundaryLabel } = selected;
        const statusId = selectedTab === TAB_PROJECTS ? "10" : "20";

        setIsLoadingProjects(true);
        setFilterError(null); setMapError(null);
        setProjects([]); setProjectLocations([]);

        try {
            const body = { BoundaryLevelID: String(boundaryLevelId), BoundaryID: String(boundaryId), StatusID: statusId, agencyid: "0", pageNo: "1", pageSize: "100" };
            const result: ProjectApiResponseV3 = await makeApiCall(PROJECTS_API_ENDPOINT, 'POST', body);

            const mappedProjects: Project[] = [];
            const tempMapMarkers: MapMarkerData[] = [];

            result.data.forEach((item) => {
                mappedProjects.push({ id: item.projectID, name: item.projectName, status: 'Ongoing', locationName: item.projectlocationName || 'N/A', department: item.ImplementAgencyName || 'Unknown Dept.', amount: parseFloat(item.projectAmount as any) || undefined, startDate: item.projectStartDate, expectedCompletionDate: item.projectExpectedCompletionDate });
                const location = item.locations?.[0];
                const lat = parseFloat(location?.projectlatitude);
                const lon = parseFloat(location?.projectlongitude);
                if (!isNaN(lat) && !isNaN(lon)) {
                    tempMapMarkers.push({ id: item.projectID, latitude: lat, longitude: lon, name: location.projectlocationName || item.projectName });
                }
            });

            setProjects(mappedProjects);
            setProjectLocations(tempMapMarkers);

            if (mappedProjects.length > 0) {
                setIsFilterCollapsed(true);
            } else {
                setFilterError(`No ${selectedTab} found for ${boundaryLabel}.`);
            }

            const allPoints: LatLng[] = [...tempMapMarkers, ...(userLocation ? [userLocation] : [])];
             if (allPoints.length > 0) {
                 const latitudes = allPoints.map(loc => loc.latitude); const longitudes = allPoints.map(loc => loc.longitude);
                 const minLat = Math.min(...latitudes); const maxLat = Math.max(...latitudes);
                 const minLon = Math.min(...longitudes); const maxLon = Math.max(...longitudes);
                 setMapRegion({ latitude: (minLat + maxLat) / 2, longitude: (minLon + maxLon) / 2, latitudeDelta: Math.max(0.01, (maxLat - minLat) * 1.5), longitudeDelta: Math.max(0.01, (maxLon - minLon) * 1.5) });
            } else {
                setMapRegion(userLocation ? undefined : DEFAULT_MAP_REGION); // If user location exists, let map center on it
                setMapError(`No valid locations found for filtered ${selectedTab} in ${boundaryLabel}.`);
            }
        } catch (error: any) {
            setFilterError(error.message || `Failed to load ${selectedTab}.`);
            setMapError(error.message || `Failed to load ${selectedTab} locations.`);
        }
        finally { setIsLoadingProjects(false); }
     }, [getSelectedBoundary, authToken, makeApiCall, userLocation, selectedTab]);

    // --- Initial Fetch Placeholder ---
    useEffect(() => {
        if (authToken && !initialHardcodedFetchDone.current) {
            initialHardcodedFetchDone.current = true;
        }
    }, [authToken]);


    // --- Fetch User Location on Mount ---
    useEffect(() => {
        if (!userLocationFetchAttempted) { fetchUserLocation(); }
    }, [userLocationFetchAttempted]);


    // --- Fetch Initial Sub-Divisions to Kickstart Filtering ---
    useEffect(() => {
        if (authToken && subDivisionOptions.length === 0 && !isLoadingSubDivisions && !boundaryFetchFatal) {
            setIsLoadingSubDivisions(true);
            fetchBoundaryData("2", "9", "0")
                .then(options => {
                    setSubDivisionOptions(options);
                    if (options.length === 0) setFilterError("No sub-divisions found to start filtering.");
                })
                .catch(error => setFilterError(error.message || "Failed to load initial filters."))
                .finally(() => setIsLoadingSubDivisions(false));
        }
    }, [authToken, fetchBoundaryData, subDivisionOptions.length, isLoadingSubDivisions, boundaryFetchFatal]);


    // --- EFFECT: Trigger Project Fetch When Boundary or Tab Changes ---
    useEffect(() => {
        const selectedBoundary = getSelectedBoundary();
        if (selectedBoundary) {
            fetchProjectsByFilter();
        } else if (initialHardcodedFetchDone.current) {
            setProjects([]);
            setProjectLocations([]);
            setFilterError(null);
            setMapRegion(userLocation ? undefined : DEFAULT_MAP_REGION);
        }
    }, [getSelectedBoundary, fetchProjectsByFilter, selectedTab]);

    // --- Select Handlers (with reset logic) ---
    const handleSubDivisionSelect = useCallback((option: DropdownOption) => {
        setVisibleMenu(null);
        setSelectedSubDivision(option);
        setSelectedAreaType(null); setBlockMunicipalityOptions([]);
        setSelectedBlockMunicipality(null); setGpWardOptions([]);
        setSelectedGpWard(null);
        setSearchQuery(''); setIsFilterCollapsed(false); setFilterError(null);
    }, []);

    const handleAreaTypeSelect = useCallback(async (option: DropdownOption) => {
        setVisibleMenu(null);
        if (!selectedSubDivision) return;
        setSelectedAreaType(option);
        setSelectedBlockMunicipality(null); setGpWardOptions([]);
        setSelectedGpWard(null);
        setSearchQuery(''); setIsFilterCollapsed(false); setFilterError(null);

        setIsLoadingBlockMunicipality(true);
        setBlockMunicipalityOptions([]);
        try {
            const options = await fetchBoundaryData(selectedSubDivision.levelId!, selectedSubDivision.value, option.value);
            setBlockMunicipalityOptions(options);
            if (options.length === 0) setFilterError(`No ${option.value === 0 ? 'Blocks' : 'Municipalities'} found.`);
        } catch (error: any) { setFilterError(error.message || "Failed to load Blocks/Municipalities."); }
        finally { setIsLoadingBlockMunicipality(false); }
    }, [selectedSubDivision, fetchBoundaryData]);

    const handleBlockMunicipalitySelect = useCallback(async (option: DropdownOption) => {
        setVisibleMenu(null);
        if (!selectedAreaType) return;
        setSelectedBlockMunicipality(option);
        setSelectedGpWard(null); setGpWardOptions([]);
        setSearchQuery(''); setIsFilterCollapsed(false); setFilterError(null);

        setIsLoadingGpWard(true);
        setGpWardOptions([]);
        try {
            const options = await fetchBoundaryData(option.levelId!, option.value, selectedAreaType.value);
            setGpWardOptions(options);
            if (options.length === 0) setFilterError(`No ${selectedAreaType.value === 0 ? 'GPs' : 'Wards'} found.`);
        } catch (error: any) { setFilterError(error.message || "Failed to load GPs/Wards."); }
        finally { setIsLoadingGpWard(false); }
    }, [selectedAreaType, fetchBoundaryData]);

    const handleGpWardSelect = useCallback((option: DropdownOption) => {
        setVisibleMenu(null);
        setSelectedGpWard(option);
        setSearchQuery(''); setFilterError(null);
    }, []);

     // --- Function to Fetch User's Current Location and Name ---
     const fetchUserLocation = useCallback(async () => {
         setIsGettingUserLocation(true); setUserLocationFetchAttempted(true); setMapError(null);
         try {
             let { status } = await Location.requestForegroundPermissionsAsync();
             if (status !== 'granted') { throw new Error("Location permission denied."); }
             let location = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High, timeout: 15000 });
             const userLatLng: LatLng = { latitude: location.coords.latitude, longitude: location.coords.longitude };
             setUserLocation(userLatLng);
             Location.reverseGeocodeAsync(userLatLng).then(geo => {
                 if (geo.length > 0) {
                     const { city, district, subregion, name } = geo[0];
                     setUserLocationName([name, city, district || subregion].filter(Boolean).join(', '));
                 }
             });
             if (projectLocations.length === 0){
                setMapRegion({ latitude: userLatLng.latitude, longitude: userLatLng.longitude, latitudeDelta: 0.05, longitudeDelta: 0.05 });
             }
         } catch (error: any) {
             setMapError(error.message || 'Could not retrieve your location.');
             Alert.alert("Location Error", error.message || 'An unknown error occurred while fetching your location.');
         } finally {
             setIsGettingUserLocation(false);
         }
     }, [projectLocations.length]);

    // --- Render Helpers ---
    const renderDropdown = (label: string, value: DropdownOption | null, options: DropdownOption[], onSelect: (option: DropdownOption) => void, menuKey: string, disabled: boolean = false, loading: boolean = false) => (
        <View style={styles.dropdownContainer}>
            <Text style={[styles.dropdownLabel, disabled && styles.dropdownLabelDisabled]}>{label}</Text>
            <Menu
                visible={visibleMenu === menuKey}
                onDismiss={() => setVisibleMenu(null)}
                contentStyle={styles.menuContent}
                anchor={
                    <TouchableRipple onPress={() => { Keyboard.dismiss(); if (!disabled && !loading) setVisibleMenu(menuKey); }} style={[styles.dropdownAnchor, disabled && styles.dropdownAnchorDisabled]} disabled={disabled || loading}>
                        <View style={styles.dropdownAnchorContent}>
                            <MaterialCommunityIcons name="map-marker-outline" size={20} color={value ? theme.colors.primary : theme.colors.onSurfaceVariant} style={styles.dropdownIconLeft}/>
                            <Text style={[styles.dropdownValueText, !value && styles.dropdownPlaceholderText]} numberOfLines={1}>
                                {value ? value.label : `Select ${label}...`}
                            </Text>
                            {loading ? (<ActivityIndicator size={22} color={theme.colors.primary} />)
                             : (<MaterialCommunityIcons name="chevron-down" size={24} color={theme.colors.onSurfaceVariant} />)
                            }
                        </View>
                    </TouchableRipple>
                }
            >
                <ScrollView style={{ maxHeight: Dimensions.get('window').height * 0.3 }} nestedScrollEnabled>
                    {options.length > 0 ? (
                        options.map((option) => ( <Menu.Item key={`${menuKey}-${option.value}`} onPress={() => onSelect(option)} title={option.label} style={styles.menuItem} titleStyle={styles.menuItemTitle} leadingIcon={value?.value === option.value ? "check-circle" : "circle-outline"} /> ))
                    ) : ( <Menu.Item title={loading ? "Loading..." : "No options available"} disabled /> )
                    }
                </ScrollView>
            </Menu>
        </View>
    );

    const formatDate = (dateString: string | null | undefined): string => { if (!dateString) return 'N/A'; try { return new Date(dateString).toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' }); } catch (e) { return 'Invalid Date'; } };
    const formatCurrency = (amount: number | undefined): string => { if (amount === undefined || isNaN(amount)) return 'N/A'; try { return `₹${amount.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`; } catch (e) { return 'N/A'; } };

    const renderProjectItem = ({ item }: { item: Project }) => (
        <Card style={styles.projectCard} mode="elevated" elevation={2}>
            <TouchableRipple style={styles.cardTouchable} onPress={() => navigation.navigate('WorkOrderDetail', { projectId: item.id })} rippleColor={theme.colors.primaryContainer} >
                <View>
                    <View style={styles.cardHeader}>
                        <View style={styles.cardTitleContainer}>
                           <Text style={styles.projectTitle} numberOfLines={2}>{item.name}</Text>
                           <Text style={styles.projectSubtitle}>{item.department}</Text>
                        </View>
                        <MaterialCommunityIcons name="chevron-right" size={28} color={theme.colors.onSurfaceVariant} />
                    </View>
                    <Divider style={styles.cardDivider} />
                    <Card.Content style={styles.cardContent}>
                        <View style={styles.detailGrid}>
                            <View style={styles.detailItem}>
                                <MaterialCommunityIcons name="map-marker-radius-outline" size={16} color={theme.colors.onSurfaceVariant}/>
                                <Text style={styles.detailText} numberOfLines={1}>{item.locationName || 'N/A'}</Text>
                            </View>
                             <View style={styles.detailItem}>
                                <MaterialCommunityIcons name="cash-multiple" size={16} color={theme.colors.onSurfaceVariant}/>
                                <Text style={[styles.detailText, {color: theme.colors.primary, fontWeight: 'bold'}]}>{formatCurrency(item.amount)}</Text>
                            </View>
                        </View>
                         <View style={styles.detailGrid}>
                             <View style={styles.detailItem}>
                                <MaterialCommunityIcons name="calendar-check-outline" size={16} color={theme.colors.onSurfaceVariant}/>
                                <Text style={styles.detailText}>Start: {formatDate(item.startDate)}</Text>
                            </View>
                             <View style={styles.detailItem}>
                                <MaterialCommunityIcons name="calendar-sync-outline" size={16} color={theme.colors.onSurfaceVariant}/>
                                <Text style={styles.detailText}>End: {formatDate(item.expectedCompletionDate)}</Text>
                            </View>
                        </View>
                    </Card.Content>
                </View>
            </TouchableRipple>
        </Card>
    );

    const renderListEmptyComponent = () => {
        let icon: any = "file-search-outline";
        let title = "No Results";
        let message = "Please adjust your filters or search term.";

        if (isLoadingProjects) {
            return (
                <View style={styles.emptyContainer}>
                    <ActivityIndicator size="large" color={theme.colors.primary} />
                    <Text style={styles.emptyTitle}>Loading {selectedTab}...</Text>
                </View>
            );
        }
        if (searchQuery && filteredProjects.length === 0) {
            icon = "magnify-close";
            title = "No Matches Found";
            message = `Your search for "${searchQuery}" didn't return any results.`;
        } else if (!selectedBoundary) {
            icon = "filter-variant";
            title = "Select a Location";
            message = "Please use the filters above to find projects or assets in a specific area.";
        } else if (filterError) {
            icon = "cloud-alert-outline";
            title = "Data Unavailable";
            message = filterError;
        } else {
             icon = "folder-open-outline";
             title = `No ${selectedTab} Found`;
             message = `There are no ${selectedTab} to display for the selected location.`;
        }

        return (
            <View style={styles.emptyContainer}>
                <MaterialCommunityIcons name={icon} size={64} color={theme.colors.onSurfaceDisabled} />
                <Text style={styles.emptyTitle}>{title}</Text>
                <Text style={styles.emptyMessage}>{message}</Text>
                {filterError && (
                    <Button mode="outlined" onPress={fetchProjectsByFilter} icon="refresh">
                        Try Again
                    </Button>
                )}
            </View>
        );
    };

    const MapOverlay = ({ icon, title, message, onRetry, retryIcon, retryText }: any) => (
        <View style={styles.mapOverlay}>
            <MaterialCommunityIcons name={icon} size={50} color={theme.colors.onSurfaceVariant} style={{ marginBottom: 16 }}/>
            <Text style={styles.mapOverlayTitle}>{title}</Text>
            {message && <Text style={styles.mapOverlayMessage}>{message}</Text>}
            {onRetry && (
                 <Button mode="outlined" onPress={onRetry} icon={retryIcon} style={{marginTop: 20}} compact>
                    {retryText}
                </Button>
            )}
        </View>
    );

    const renderMapContent = () => {
        if (isGettingUserLocation) return <MapOverlay icon="crosshairs-gps" title="Getting Your Location..." />;
        if (isLoadingProjects) return <MapOverlay icon="cogs" title={`Loading ${selectedTab}...`} />;
        if (mapError) return <MapOverlay icon="map-marker-off-outline" title="Map Error" message={mapError} onRetry={fetchUserLocation} retryIcon="crosshairs-gps" retryText="Retry Location"/>;

        const hasMarkers = projectLocations.length > 0 || userLocation;
        if (!hasMarkers) {
             return <MapOverlay icon="map-search-outline" title="No Locations to Display" message="Select a filter to see items on the map, or grant location permission." />;
        }

        return (
            <MapView style={StyleSheet.absoluteFill} initialRegion={DEFAULT_MAP_REGION} region={mapRegion} provider="google" >
                <UrlTile urlTemplate={OSM_TILE_URL} zIndex={-1} />
                {projectLocations.map((loc) => (
                    <Marker
                        key={`project-${loc.id}`}
                        coordinate={loc}
                        title={loc.name}
                        pinColor="red"
                        onPress={() => navigation.navigate('WorkOrderDetail', { projectId: loc.id })}
                    />
                ))}
                 {userLocation && (
                    <Marker
                        key="user-location"
                        coordinate={userLocation}
                        title="Your Location"
                        description={userLocationName || ''}
                        pinColor={theme.colors.primary}
                    />
                 )}
            </MapView>
        );
    };

    if (sessionExpired) {
        return (
            <SafeAreaView style={styles.centeredPage}>
                <Card style={styles.modalCard}>
                    <Card.Content style={styles.modalContent}>
                        <MaterialCommunityIcons name="alert-circle-outline" size={48} color={theme.colors.error} style={{ marginBottom: 16 }} />
                        <Text variant="headlineSmall" style={{ color: theme.colors.error, marginBottom: 8 }}>Session Expired</Text>
                        <Text variant="bodyLarge" style={{ textAlign: 'center', marginBottom: 24, color: theme.colors.onSurfaceVariant }}>
                            Your session has expired. Please log in again.
                        </Text>
                        <Button mode="contained" onPress={() => { setSessionExpired(false); handleLogout(); }}>
                            Go to Login
                        </Button>
                    </Card.Content>
                </Card>
            </SafeAreaView>
        );
    }
    if (boundaryFetchFatal) {
        return (
             <SafeAreaView style={styles.centeredPage}>
                <Card style={styles.modalCard}>
                    <Card.Content style={styles.modalContent}>
                        <MaterialCommunityIcons name="router-network" size={48} color={theme.colors.error} style={{ marginBottom: 16 }} />
                        <Text variant="headlineSmall" style={{ color: theme.colors.error, marginBottom: 8 }}>Connection Error</Text>
                        <Text variant="bodyLarge" style={{ textAlign: 'center', marginBottom: 24, color: theme.colors.onSurfaceVariant }}>
                           Failed to load critical location data. Please check your connection and log in again.
                        </Text>
                        <Button mode="contained" onPress={handleLogout}>
                            Go to Login
                        </Button>
                    </Card.Content>
                </Card>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
            <StatusBar barStyle="light-content" backgroundColor={APPBAR_COLOR} />
            <Appbar.Header style={styles.appbar} elevated>
                <Appbar.Content title="Inspection Dashboard" titleStyle={styles.appbarTitle} />
                <Appbar.Action icon={isGettingUserLocation ? "loading" : "crosshairs-gps"} onPress={fetchUserLocation} disabled={isGettingUserLocation} />
                <Appbar.Action icon="logout" onPress={() => Alert.alert("Confirm Logout", "Are you sure you want to log out?", [{text: "Cancel"}, {text: "Logout", onPress: handleLogout, style: 'destructive'}])} />
            </Appbar.Header>

            <FlatList
                ListHeaderComponent={
                    <>
                        <View style={styles.headerContainer}>
                            <SegmentedButtons
                                value={selectedTab}
                                onValueChange={(val) => {
                                    if(val) setSelectedTab(val as any);
                                }}
                                buttons={[
                                    { value: TAB_PROJECTS, label: "Projects", icon: "briefcase-outline" },
                                    { value: TAB_ASSETS, label: "Assets", icon: "cube-outline" }
                                ]}
                            />
                        </View>

                        <Surface style={styles.mapSurface} elevation={1}>
                            <View style={styles.mapContainer}>
                                {renderMapContent()}
                            </View>
                        </Surface>

                        <Surface style={styles.filterSurface} elevation={1}>
                            <TouchableRipple onPress={() => setIsFilterCollapsed(c => !c)} disabled={isLoadingSubDivisions}>
                                <View style={styles.filterHeader}>
                                    <View style={{flexDirection: 'row', alignItems: 'center', flex: 1}}>
                                        <MaterialCommunityIcons name="filter-variant" size={24} color={theme.colors.primary} />
                                        <Text style={styles.filterHeaderText}>Filter by Location</Text>
                                        {isFilterCollapsed && selectedBoundary && (<Text style={styles.filterSummaryText} numberOfLines={1}>: {selectedBoundary.label}</Text>)}
                                    </View>
                                    {isLoadingSubDivisions
                                        ? <ActivityIndicator color={theme.colors.primary} />
                                        : <MaterialCommunityIcons name={isFilterCollapsed ? "chevron-down" : "chevron-up"} size={26} color={theme.colors.onSurfaceVariant} />
                                    }
                                </View>
                            </TouchableRipple>
                            {!isFilterCollapsed && (
                                <View style={styles.filterContent}>
                                    {renderDropdown("Sub-Division", selectedSubDivision, subDivisionOptions, handleSubDivisionSelect, 'subdivision', false, isLoadingSubDivisions)}
                                    {renderDropdown("Area Type", selectedAreaType, areaTypeOptions, handleAreaTypeSelect, 'areatype', !selectedSubDivision)}
                                    {renderDropdown("Block / Municipality", selectedBlockMunicipality, blockMunicipalityOptions, handleBlockMunicipalitySelect, 'blockmuni', !selectedAreaType, isLoadingBlockMunicipality)}
                                    {renderDropdown("GP / Ward", selectedGpWard, gpWardOptions, handleGpWardSelect, 'gpward', !selectedBlockMunicipality, isLoadingGpWard)}
                                </View>
                            )}
                        </Surface>
                        
                        {/* REVAMP: New List Control Surface combining header and search */}
                        <Surface style={styles.listControlsSurface} elevation={1}>
                            <View style={styles.listHeaderContainer}>
                                <Text style={styles.listHeaderTitle}>
                                    {searchQuery ? "Search Results" : selectedBoundary ? `${selectedTab.charAt(0).toUpperCase() + selectedTab.slice(1)} in ${selectedBoundary.label}` : `All ${selectedTab}`}
                                </Text>
                                {!isLoadingProjects &&
                                    <Text style={styles.listHeaderCount}>
                                        {filteredProjects.length} Found
                                    </Text>
                                }
                            </View>
                            <Searchbar
                               placeholder={`Search in ${selectedBoundary ? selectedBoundary.label : 'results'}...`}
                               onChangeText={setSearchQuery}
                               value={searchQuery}
                               style={styles.searchbar}
                               elevation={0} // The surface provides elevation
                               disabled={isLoadingProjects || !selectedBoundary}
                            />
                             {filterError && !isLoadingProjects && projects.length > 0 && <HelperText type="error" visible>{filterError}</HelperText>}
                        </Surface>
                    </>
                }
                data={filteredProjects}
                renderItem={renderProjectItem}
                keyExtractor={(item) => item.id.toString()}
                contentContainerStyle={styles.listContentContainer}
                ListEmptyComponent={renderListEmptyComponent}
            />
        </SafeAreaView>
    );
};

// --- REVAMPED STYLES ---
import type { MD3Theme as Theme } from 'react-native-paper';

const getStyles = (theme: Theme) => {
    const SPACING = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 };
    const BORDER_RADIUS = theme.roundness * 3; // 12px

    return StyleSheet.create({
    // --- Main Layout & Appbar ---
    container: { flex: 1, backgroundColor: theme.colors.background },
    appbar: { backgroundColor: theme.colors.primary },
    appbarTitle: { fontWeight: '600', color: '#ffffff' },
    centeredPage: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: SPACING.lg, backgroundColor: theme.colors.background },

    // --- Modal Cards (Session Expired, etc.) ---
    modalCard: { width: '95%', maxWidth: 400, borderRadius: BORDER_RADIUS, padding: SPACING.sm },
    modalContent: { alignItems: 'center', padding: SPACING.md },

    // --- Top Header Section (Tabs) ---
    headerContainer: { paddingHorizontal: SPACING.md, paddingTop: SPACING.lg, paddingBottom: SPACING.sm },
    
    // --- Map Section ---
    mapSurface: { marginHorizontal: SPACING.md, borderRadius: BORDER_RADIUS, overflow: 'hidden', elevation: 2, marginBottom: SPACING.md },
    mapContainer: { width: '100%', height: Dimensions.get('window').height * 0.3, backgroundColor: theme.colors.surfaceDisabled },
    mapOverlay: { ...StyleSheet.absoluteFillObject, justifyContent: 'center', alignItems: 'center', padding: SPACING.lg, backgroundColor: theme.colors.surfaceVariant },
    mapOverlayTitle: { ...theme.fonts.titleMedium, color: theme.colors.onSurface, textAlign: 'center' },
    mapOverlayMessage: { ...theme.fonts.bodyMedium, color: theme.colors.onSurfaceVariant, textAlign: 'center', marginTop: SPACING.xs },

    // --- Filter Section ---
    filterSurface: { marginHorizontal: SPACING.md, borderRadius: BORDER_RADIUS, backgroundColor: theme.colors.surface, elevation: 2, marginBottom: SPACING.md },
    filterHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: SPACING.lg },
    filterHeaderText: { ...theme.fonts.titleMedium, color: theme.colors.primary, marginLeft: SPACING.md, flexShrink: 1 },
    filterSummaryText: { ...theme.fonts.bodyMedium, color: theme.colors.onSurfaceVariant, marginLeft: SPACING.xs, flex: 1 },
    filterContent: { padding: SPACING.lg, paddingTop: SPACING.sm, borderTopWidth: 1, borderTopColor: theme.colors.outlineVariant },

    // --- Dropdown Styles (used by renderDropdown) ---
    dropdownContainer: { marginBottom: SPACING.lg },
    dropdownLabel: { ...theme.fonts.labelSmall, color: theme.colors.onSurfaceVariant, textTransform: 'uppercase', marginBottom: SPACING.xs, marginLeft: SPACING.xs },
    dropdownLabelDisabled: { color: theme.colors.onSurfaceDisabled },
    dropdownAnchor: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SPACING.md, borderRadius: theme.roundness * 2, borderWidth: 1, borderColor: theme.colors.outline, backgroundColor: theme.colors.surface, minHeight: 52 },
    dropdownAnchorDisabled: { backgroundColor: theme.colors.surfaceDisabled, borderColor: 'transparent' },
    dropdownAnchorContent: { flexDirection: 'row', alignItems: 'center', flex: 1 },
    dropdownIconLeft: { marginRight: SPACING.md },
    dropdownValueText: { ...theme.fonts.bodyLarge, color: theme.colors.onSurface, flex: 1 },
    dropdownPlaceholderText: { color: theme.colors.onSurfaceVariant },
    menuContent: { backgroundColor: theme.colors.elevation.level2, borderRadius: theme.roundness * 2 },
    menuItem: { paddingHorizontal: SPACING.lg },
    menuItemTitle: { ...theme.fonts.bodyLarge },

    // --- REVAMP: List Controls (Header + Search) ---
    listControlsSurface: {
        marginHorizontal: SPACING.md,
        borderRadius: BORDER_RADIUS,
        padding: SPACING.lg,
        backgroundColor: theme.colors.surface,
        elevation: 2,
        marginBottom: SPACING.md,
    },
    listHeaderContainer: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: SPACING.md,
    },
    listHeaderTitle: {
        ...theme.fonts.titleMedium,
        color: theme.colors.onSurface,
        flex: 1,
    },
    listHeaderCount: {
        ...theme.fonts.bodyMedium,
        color: theme.colors.onSurfaceVariant,
        marginLeft: SPACING.sm,
    },
    searchbar: {
        borderRadius: theme.roundness * 2, // 8px
        height: 50,
        backgroundColor: theme.colors.background, // A slightly different color to stand out
    },

    // --- Project List & Items ---
listContentContainer: { paddingHorizontal: SPACING.md, paddingBottom: 100 },
    projectCard: { marginBottom: SPACING.md, borderRadius: BORDER_RADIUS, backgroundColor: theme.colors.surface },
    cardTouchable: { borderRadius: BORDER_RADIUS, overflow: 'hidden' },
    cardHeader: { flexDirection: 'row', alignItems: 'center', padding: SPACING.lg },
    cardTitleContainer: { flex: 1, marginRight: SPACING.md },
    projectTitle: { ...theme.fonts.titleMedium, color: theme.colors.onSurface, lineHeight: 22 },
    projectSubtitle: { ...theme.fonts.bodyMedium, color: theme.colors.onSurfaceVariant, marginTop: 2 },
    cardDivider: { backgroundColor: theme.colors.outlineVariant },
    cardContent: { paddingTop: SPACING.md, paddingBottom: SPACING.lg, paddingHorizontal: SPACING.lg },
    detailGrid: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: SPACING.sm },
    detailItem: { flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: SPACING.sm },
    detailText: { ...theme.fonts.bodyMedium, marginLeft: SPACING.sm, flexShrink: 1 },

    // --- Empty/Loading State Container ---
    emptyContainer: { justifyContent: 'center', alignItems: 'center', padding: SPACING.xl, minHeight: Dimensions.get('window').height * 0.25 },
    emptyTitle: { ...theme.fonts.titleLarge, color: theme.colors.onSurface, textAlign: 'center', marginTop: SPACING.lg },
    emptyMessage: { ...theme.fonts.bodyMedium, color: theme.colors.onSurfaceVariant, textAlign: 'center', marginTop: SPACING.sm, lineHeight: 20, maxWidth: '90%' },
});
};

export default InspectionDashboardScreen;