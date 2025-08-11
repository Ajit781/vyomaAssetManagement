import React, { useState, useEffect, useCallback } from 'react';
import {
    StyleSheet,
    View,
    ScrollView,
    TouchableOpacity,
    Switch,
    ActivityIndicator,
    // RefreshControl // Import if using pull-to-refresh
} from 'react-native';
import {
    Text,
    Appbar,
    Surface,
    Divider,
    Avatar,
    List,
    Snackbar,
} from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { StackNavigationProp } from '@react-navigation/stack';
import * as SecureStore from 'expo-secure-store';
import { API_ENDPOINTS } from '../../services/api-service';
// No Axios needed
import { theme } from '../theme'; // Assuming theme might have a dark blue and error color
import { RootStackParamList } from '../types/navigation';

// --- Configuration ---
const serverUrl = 'http://115.187.62.16:8061';
const PROFILE_API_URL = `${serverUrl}/api/show-user-profile`; // Define specific URL
const TOKEN_KEY = 'authToken'; // Key for the authentication token
const USER_NAME_KEY = 'storedUserName'; // Key for storing UserName
const USER_PASSWORD_KEY = 'storedUserPassword'; // Key for storing UserPassword

// --- Interfaces ---
interface UserProfileData {
    UserID: number;
    BoundaryLevelID: number;
    BoundaryID: number;
    UserFullName: string;
    UserEmail: string | null;
    UserPhoneNumber: string | null;
    BoundaryName: string; // Keep in interface, just won't display it
    UserTypeID: number;
    UserTypeName: string;
    DeparmentID: number;
    DeparmentName: string;
    Username: string;
}

type ProfileScreenNavigationProp = StackNavigationProp<
    RootStackParamList,
    'Profile'
>;

interface ProfileScreenProps {
    navigation: ProfileScreenNavigationProp;
}

// Define a dark blue color (adjust hex code as needed)
const darkBlue = '#1A237E'; // Example dark blue color

const ProfileScreen: React.FC<ProfileScreenProps> = ({ navigation }) => {
    const [darkMode, setDarkMode] = useState<boolean>(false);
    const [notifications, setNotifications] = useState<boolean>(true);

    // --- API Data State ---
    const [profileData, setProfileData] = useState<UserProfileData | null>(null);
    const [isLoading, setIsLoading] = useState<boolean>(true);
    const [error, setError] = useState<string | null>(null);
    const [snackbarVisible, setSnackbarVisible] = useState<boolean>(false);
    const [localUsername, setLocalUsername] = useState<string | null>(null); // Optional fallback

    // --- Logout Handler ---
     const handleLogout = useCallback(async (isForced = false) => {
        console.log("Logging out from Profile screen.");
        if (!isForced) {
           setProfileData(null);
        }
        await SecureStore.deleteItemAsync(TOKEN_KEY);
        await SecureStore.deleteItemAsync(USER_NAME_KEY);
        await SecureStore.deleteItemAsync(USER_PASSWORD_KEY);

        navigation.getParent()?.reset({
            index: 0,
            routes: [{ name: 'Login' }],
        });
    }, [navigation]);


    // --- Fetch User Profile ---
    const fetchUserProfile = useCallback(async () => {
        setIsLoading(true);
        setError(null);
        setProfileData(null);
        console.log('Attempting to fetch profile using fetch & Token (Header) + User/Pass (Body)...');

        let token: string | null = null;
        let storedUserName: string | null = null;
        let storedUserPassword: string | null = null;

        try {
             const localUser = await SecureStore.getItemAsync(USER_NAME_KEY);
             setLocalUsername(localUser);
        } catch (e) {
             console.warn("Could not retrieve local username:", e);
        }

        try {
            token = await SecureStore.getItemAsync(TOKEN_KEY);
            storedUserName = await SecureStore.getItemAsync(USER_NAME_KEY);
            storedUserPassword = await SecureStore.getItemAsync(USER_PASSWORD_KEY);

            const trimmedStoredUserName = storedUserName?.trim();

            if (!token || !trimmedStoredUserName || !storedUserPassword) {
                 console.error('Token, Username or Password missing from SecureStore.');
                 let missing = [];
                 if (!token) missing.push('token');
                 if (!trimmedStoredUserName) missing.push('username');
                 if (!storedUserPassword) missing.push('password');
                setError(`Required authentication details missing (${missing.join(', ')}). Please log in again.`);
                setIsLoading(false);
                await handleLogout(true);
                return;
            }

            const headers = {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json',
                'Accept': 'application/json',
            };

            const requestBody = {
                UserName: trimmedStoredUserName,
                UserPassword: storedUserPassword,
            };

            console.log('Sending POST to:', PROFILE_API_URL);
            console.log('Using Authorization Header: Bearer ******');
            console.log('Request Body being sent:', JSON.stringify(requestBody).replace(storedUserPassword, '******'));

            const response = await fetch(API_ENDPOINTS.USER.PROFILE , {
                method: 'POST',
                headers: headers,
                body: JSON.stringify(requestBody),
            });

            console.log('Fetch response status:', response.status);

             if (response.status === 401 || response.status === 403) {
                 setError(`Authentication failed (${response.status}). Session or credentials invalid. Please log in again.`);
                 setIsLoading(false);
                 await handleLogout(true);
                 return;
            }

            let result: any = null;
            let responseErrorMessage: string | null = null;
             try {
                result = await response.json();
                console.log('Parsed API Response Data (fetch - combined):', result);
                responseErrorMessage = result?.message;
             } catch(parseError) {
                 console.warn("Could not parse response JSON (fetch - combined):", parseError);
                 if (!response.ok) {
                     throw new Error(`Failed to fetch profile (HTTP ${response.status}). Response not valid JSON.`);
                 }
                 result = null;
             }

            if (!response.ok) {
                let errorMessage = `Failed to fetch profile (HTTP ${response.status}).`;
                if (responseErrorMessage) {
                     errorMessage = `Error: ${responseErrorMessage} (Code: ${response.status})`;
                     if (response.status === 400 && result?.ErrorCode === 'ERR_08' ) {
                         errorMessage = `Error: ${responseErrorMessage} (Code: ${result.ErrorCode})`;
                     }
                 }
                throw new Error(errorMessage);
            }

             if (!result) {
                 console.error("ProfileScreen: Successful HTTP status but failed to parse JSON response.");
                 throw new Error("Received success status from server, but response format was invalid.");
            }

            if (result.status === 0 && result.data && Array.isArray(result.data) && result.data.length > 0) {
                const userProfile: UserProfileData = result.data[0];
                setProfileData(userProfile);
                setError(null);
                console.log("ProfileScreen: Successfully fetched and parsed profile data (fetch - combined).");

            } else if (result.status === 0) {
                console.warn("ProfileScreen: API returned status 0 but profile data format was unexpected or empty.", result);
                setError("Received success status from API, but profile data format was incorrect.");
                setProfileData(null);
            } else {
                throw new Error(responseErrorMessage || 'API returned an error status fetching profile data.');
            }

        } catch (errorCaught: any) {
            console.error("ProfileScreen: Failed to fetch profile data:", errorCaught);
             if (error === null) {
                 setError(errorCaught instanceof Error ? errorCaught.message : 'An unknown error occurred while fetching the profile.');
             }
            setProfileData(null);
        } finally {
            setIsLoading(false);
        }
    }, [navigation, handleLogout]);

    // --- useEffect hooks ---
    useEffect(() => {
        fetchUserProfile();
    }, [fetchUserProfile]);

     useEffect(() => {
        if (error) {
            setSnackbarVisible(true);
        }
    }, [error]);


    // --- renderContent function ---
    const renderContent = () => {
        if (isLoading) {
            return (
                <View style={styles.centered}>
                    <ActivityIndicator animating={true} size="large" color={theme.colors.primary} />
                    <Text style={styles.loadingText}>Loading Profile...</Text>
                </View>
            );
        }

        if (!profileData) { // Show error view
             return (
                <View style={styles.centered}>
                    <MaterialCommunityIcons name="alert-circle-outline" size={40} color={theme.colors.error} />
                    <Text style={styles.errorText}>{error || 'Could not load profile data.'}</Text>
                     <TouchableOpacity
                        style={[styles.actionButton, {marginTop: 20}]} // Keep actionButton style for retry button
                        onPress={fetchUserProfile} // Retry
                    >
                         <MaterialCommunityIcons name="refresh" size={20} color={theme.colors.primary} />
                         <Text style={styles.actionButtonText}>Retry</Text>
                    </TouchableOpacity>
                     <TouchableOpacity // Logout
                        style={[styles.logoutButton, { marginTop: 20, marginHorizontal: 0 }]}
                        onPress={() => handleLogout()}
                     >
                         {/* Icon color updated in StyleSheet */}
                         <MaterialCommunityIcons name="logout" size={20} color={styles.logoutText.color} />
                         <Text style={styles.logoutText}>Log Out</Text>
                     </TouchableOpacity>
                </View>
            );
        }

        // --- Render Profile Data ---
        return (
             <>
                {/* Profile Card */}
                <Surface style={styles.profileCard}>
                    <View style={styles.profileHeader}>
                        <Avatar.Icon size={80} icon="account" style={{ backgroundColor: theme.colors.primaryContainer }} color={theme.colors.onPrimaryContainer} />
                        <View style={styles.profileInfo}>
                            <Text style={styles.profileName}>{profileData.UserFullName}</Text>
                            <Text style={styles.profileRole}>{profileData.UserTypeName}</Text>
                        </View>
                    </View>
                    {/* Action Buttons View removed */}
                </Surface>

                {/* Personal Information */}
                <Surface style={styles.sectionCard}>
                   <Text style={styles.sectionTitle}>Personal Information</Text>
                    <View style={styles.infoRow}>
                        <MaterialCommunityIcons name="account-circle" size={20} color={theme.colors.primary} />
                        <View style={styles.infoContent}>
                            <Text style={styles.infoLabel}>Username</Text>
                            <Text style={styles.infoValue}>{profileData.Username || localUsername || 'N/A'}</Text>
                        </View>
                    </View>
                      <View style={styles.infoRow}>
                        <MaterialCommunityIcons name="email" size={20} color={theme.colors.primary} />
                        <View style={styles.infoContent}>
                            <Text style={styles.infoLabel}>Email</Text>
                            <Text style={styles.infoValue}>{profileData.UserEmail || 'N/A'}</Text>
                        </View>
                    </View>
                    <View style={styles.infoRow}>
                        <MaterialCommunityIcons name="phone" size={20} color={theme.colors.primary} />
                        <View style={styles.infoContent}>
                            <Text style={styles.infoLabel}>Phone</Text>
                            <Text style={styles.infoValue}>{profileData.UserPhoneNumber || 'N/A'}</Text>
                        </View>
                    </View>
                    {/* --- REMOVED Boundary Name Row --- */}
                    {/* <View style={styles.infoRow}>
                        <MaterialCommunityIcons name="map-marker-radius" size={20} color={theme.colors.primary} />
                        <View style={styles.infoContent}>
                            <Text style={styles.infoLabel}>Boundary</Text>
                            <Text style={styles.infoValue}>{profileData.BoundaryName}</Text>
                        </View>
                    </View> */}
                     {/* --- END REMOVAL --- */}
                    <View style={styles.infoRow}>
                        <MaterialCommunityIcons name="office-building" size={20} color={theme.colors.primary} />
                        <View style={styles.infoContent}>
                            <Text style={styles.infoLabel}>Department</Text>
                            <Text style={styles.infoValue}>{profileData.DeparmentName}</Text>
                        </View>
                    </View>
                </Surface>

                {/* App Settings */}
                {/* <Surface style={styles.sectionCard}>
                     <Text style={styles.sectionTitle}>App Settings</Text>
                    <List.Item
                        title="Dark Mode"
                        description="Enable dark theme"
                        left={props => <List.Icon {...props} icon="theme-light-dark" color={theme.colors.primary} />}
                        right={props => <Switch value={darkMode} onValueChange={setDarkMode} />}
                    />
                    <Divider />
                    <List.Item
                        title="Notifications"
                        description="Receive push notifications"
                        left={props => <List.Icon {...props} icon="bell" color={theme.colors.primary} />}
                        right={props => <Switch value={notifications} onValueChange={setNotifications} />}
                    />
                </Surface> */}

                 {/* Logout Button */}
                 <TouchableOpacity
                    style={styles.logoutButton} // Style updated below
                    onPress={() => handleLogout()}
                >
                     {/* Icon color updated below */}
                    <MaterialCommunityIcons name="logout" size={20} color={styles.logoutText.color} />
                    <Text style={styles.logoutText}>Log Out</Text>
                </TouchableOpacity>

                 <Text style={styles.versionText}>Version 1.0.0</Text>
            </>
        );
    };

    // --- Main component return ---
    return (
        <View style={styles.container}>
            <Appbar.Header style={styles.appbar}>
                <Appbar.Content
                    title="Profile"
                    titleStyle={styles.appbarTitle}
                />
                
            </Appbar.Header>
            <ScrollView
                style={styles.content}
                contentContainerStyle={styles.scrollContent}
                // Optional pull-to-refresh
                // refreshControl={
                //     <RefreshControl refreshing={isLoading} onRefresh={fetchUserProfile} colors={[theme.colors.primary]} tintColor={theme.colors.primary}/>
                // }
            >
                {renderContent()}
            </ScrollView>
            <Snackbar
                visible={snackbarVisible}
                onDismiss={() => setSnackbarVisible(false)}
                action={{
                    label: 'Dismiss',
                    onPress: () => setSnackbarVisible(false),
                }}
                duration={Snackbar.DURATION_LONG}
                style={{ backgroundColor: theme.colors.errorContainer}}
             >
               <Text style={{color: theme.colors.onErrorContainer}}>{error}</Text>
            </Snackbar>
        </View>
    );
};

// --- Styles ---
const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: theme.colors.background,
    },
    scrollContent: {
        paddingBottom: 90,
        flexGrow: 1,
    },
    appbar: {
        backgroundColor: '#0C0950',
    },
    appbarTitle: {
        fontWeight: 'bold',
        color: 'white',
    },
    content: { flex: 1, padding: 16, },
    profileCard: { borderRadius: 12, padding: 16, marginBottom: 16, elevation: 1, backgroundColor: theme.colors.surfaceVariant },
    profileHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 16, },
    profileInfo: { marginLeft: 16, flex: 1, },
    profileName: { fontSize: 20, fontWeight: 'bold', color: theme.colors.onSurfaceVariant },
    profileRole: { fontSize: 14, color: theme.colors.onSurfaceVariant + '99', marginTop: 2, },
    sectionCard: { borderRadius: 12, paddingVertical: 8, paddingHorizontal: 0, marginBottom: 16, elevation: 1, backgroundColor: theme.colors.surface },
    sectionTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 8, paddingHorizontal: 16, color: theme.colors.onSurface },
    infoRow: { flexDirection: 'row', marginBottom: 16, paddingHorizontal: 16, alignItems: 'center' },
    infoContent: { marginLeft: 16, flex: 1, },
    infoLabel: { fontSize: 14, color: theme.colors.onSurfaceVariant, },
    infoValue: { fontSize: 16, marginTop: 2, color: theme.colors.onSurface },
    // --- MODIFIED Logout Button Style ---
    logoutButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.colors.error, // Use the main error color (stronger red)
        padding: 16,
        borderRadius: 12,
        marginBottom: 16,
        marginHorizontal: 16,
    },
    logoutText: {
        // Use white text for contrast against the strong red background
        // Or use theme.colors.onError if it's defined and suitable (usually white)
        color: 'white',
        fontWeight: '500',
        marginLeft: 8,
    },
    // --- END MODIFICATION ---
    versionText: { textAlign: 'center', color: theme.colors.onSurfaceVariant, marginBottom: 16, },
    centered: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 20,
    },
    loadingText: {
        marginTop: 10,
        fontSize: 16,
        color: theme.colors.onBackground,
    },
    errorText: {
        marginTop: 10,
        fontSize: 16,
        color: theme.colors.error,
        textAlign: 'center',
    },
    // Kept actionButton styles only for the Retry button on the error screen
     actionButton: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: theme.colors.primaryContainer,
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderRadius: 20,
    },
    actionButtonText: {
        color: theme.colors.onPrimaryContainer,
        fontWeight: '500',
        marginLeft: 8,
    },
});

export default ProfileScreen;