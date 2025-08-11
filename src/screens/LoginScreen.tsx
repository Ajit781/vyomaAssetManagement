import React, { useState, useEffect, useCallback } from 'react';
import {
    StyleSheet,
    View,
    Image,
    TouchableOpacity,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    ImageBackground,
    Alert,
} from 'react-native';
import {
    Text,
    TextInput,
    Button,
    ActivityIndicator,
    Surface,
} from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { StackNavigationProp } from '@react-navigation/stack';
import { API_ENDPOINTS } from '../../services/api-service'; // Adjust path if needed
import * as SecureStore from 'expo-secure-store';
import { theme } from '../theme';
import { RootStackParamList } from '../types/navigation'; // Adjust path if needed
import * as NavigationBar from 'expo-navigation-bar';

type LoginScreenNavigationProp = StackNavigationProp<
    RootStackParamList,
    'Login'
>;

interface LoginScreenProps {
    navigation: LoginScreenNavigationProp;
}

// --- Define keys for storing credentials ---
const TOKEN_KEY = 'authToken';
const USER_NAME_KEY = 'storedUserName';
const USER_PASSWORD_KEY = 'storedUserPassword'; // Key for storing UserPassword
const USER_TYPE_KEY = 'userTypeId'; // Key for storing user type ID

const LoginScreen: React.FC<LoginScreenProps> = ({ navigation }) => {
    const [username, setUsername] = useState<string>('');
    const [password, setPassword] = useState<string>('');
    const [passwordVisible, setPasswordVisible] = useState<boolean>(false);
    const [isLoading, setIsLoading] = useState<boolean>(false); // For login button press
    const [error, setError] = useState<string | null>(null);
    const [isCheckingAuth, setIsCheckingAuth] = useState<boolean>(true); // For initial auth check
    // Add this state to allow external redirect
    const [forceShowLogin, setForceShowLogin] = useState(false);

    // --- Helper to clear auth data ---
    const clearAuthData = async () => {
        console.log("Clearing authentication data from SecureStore...");
        try {
            await SecureStore.deleteItemAsync(TOKEN_KEY);
            await SecureStore.deleteItemAsync(USER_NAME_KEY);
            await SecureStore.deleteItemAsync(USER_PASSWORD_KEY);
            await SecureStore.deleteItemAsync(USER_TYPE_KEY);
            console.log("Auth data cleared.");
        } catch (e) {
            console.error("Failed to clear auth data:", e);
        }
    };

    // --- Effect to Check Existing Authentication Status on Mount ---
    useEffect(() => {
        // Helper function for navigation after successful auto-login
        const handleSuccessfulAutoLogin = (typeIdStr: string) => {
             const numericUserTypeId = parseInt(typeIdStr, 10);
             console.log(`Automatic login: User Type ID ${numericUserTypeId} retrieved.`);
             if (numericUserTypeId === 30) {
                 console.log("Navigating automatically to MainApp for User Type 30");
                 navigation.reset({ index: 0, routes: [{ name: 'MainApp' }] });
             } else {
                 console.log(`Navigating automatically to InspectionTabNavigator for User Type ${numericUserTypeId}`);
                 navigation.reset({ index: 0, routes: [{ name: 'InspectionTabNavigator' }] });
             }
        };

        const checkAuthStatus = async () => {
            let token: string | null = null;
            let userTypeIdStr: string | null = null;
            let storedPasswordCheck: string | null = null;

            try {
                console.log("Checking for existing authentication token...");
                token = await SecureStore.getItemAsync(TOKEN_KEY);
                userTypeIdStr = await SecureStore.getItemAsync(USER_TYPE_KEY);
                storedPasswordCheck = await SecureStore.getItemAsync(USER_PASSWORD_KEY);

                if (!token || !userTypeIdStr || !storedPasswordCheck) {
                    const missing = [];
                    if (!token) missing.push('token');
                    if (!userTypeIdStr) missing.push('user type');
                    if (!storedPasswordCheck) missing.push('stored password');

                    console.log(`Required item(s) for auto-login missing (${missing.join(', ')}). Proceeding to login form.`);
                    if (token) {
                       console.log("Clearing potentially inconsistent auth data.");
                       await clearAuthData();
                    }
                    setIsCheckingAuth(false);
                    return;
                }

                // --- REMOVE API VALIDATION ---
                // Directly proceed to auto-login if all items exist
                handleSuccessfulAutoLogin(userTypeIdStr);

            } catch (error) {
                console.error("Error during authentication check:", error);
                setIsCheckingAuth(false);
            }
        };

        checkAuthStatus();
    }, [navigation]);

    // --- Effect to set Navigation Bar Color ---
    useEffect(() => {
        const setNavigationBar = async () => {
            try {
                await NavigationBar.setBackgroundColorAsync('#000000');
                if (Platform.OS === 'android') { await NavigationBar.setButtonStyleAsync('light'); }
            } catch (e) { console.warn("LoginScreen: Failed NavigationBar style set:", e); }
        };
        setNavigationBar();
    }, []);

    // --- Login Handler (Manual Login) ---
    const handleLogin = async (): Promise<void> => {
        if (!username || !password) { setError('Please enter both username and password'); return; }
        setError(null); setIsLoading(true);

        try {
            const response = await fetch(API_ENDPOINTS.AUTH.LOGIN, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                body: JSON.stringify({ username: username, password: password }),
            });

            const responseText = await response.text();
            let data;
            try { data = JSON.parse(responseText); }
            catch (parseError) { setIsLoading(false); setError('Failed to process server response.'); console.error("JSON Parse Error:", parseError, "\nResponse Text:", responseText); return; }

            if (response.ok && data.status === 0) {
                const responseData = data.data;
                const token = data.token;

                if (responseData && typeof responseData.user_type_id !== 'undefined' && token) {
                    const userTypeId = responseData.user_type_id;
                    const numericUserTypeId = parseInt(String(userTypeId), 10);

                    // --- MODIFICATION: REMOVED the check that restricted users. ---
                    // The old check was: if (numericUserTypeId !== 30 && numericUserTypeId !== 50) { ... error ... }
                    // Now, any user type received from a successful login is considered valid.

                    try {
                        await clearAuthData();

                        await SecureStore.setItemAsync(TOKEN_KEY, token);
                        await SecureStore.setItemAsync(USER_NAME_KEY, username);
                        await SecureStore.setItemAsync(USER_PASSWORD_KEY, password);
                        await SecureStore.setItemAsync(USER_TYPE_KEY, String(userTypeId));
                        console.log(`--- SAVED UserTypeID (${userTypeId}) and Password after manual login ---`);
                        
                        // Optional verification
                        const verifyTypeId = await SecureStore.getItemAsync(USER_TYPE_KEY);
                        if (!verifyTypeId) { console.error("!!! LOGIN SAVE VERIFICATION FAILED!"); Alert.alert("Session Save Error", "Failed to verify stored credentials."); }


                        setIsLoading(false);

                        // --- MODIFIED NAVIGATION LOGIC ---
                        // If user type is 30, go to the main app.
                        // For ANY OTHER user type, go to the inspection dashboard.
                        if (numericUserTypeId === 30) {
                            console.log("Navigating User Type 30 to MainApp");
                            navigation.reset({ index: 0, routes: [{ name: 'MainApp' }] });
                        } else {
                            console.log(`Navigating User Type ${numericUserTypeId} to InspectionTabNavigator`);
                            navigation.reset({ index: 0, routes: [{ name: 'InspectionTabNavigator' }] });
                        }

                    } catch (storeError) {
                        console.error("!!! FAILED to save session details (Manual):", storeError);
                        setIsLoading(false); setError("Login OK, but failed to save session. Try again.");
                    }
                } else {
                    setIsLoading(false);
                    if (!responseData) setError("Login failed: Missing user data.");
                    else if (typeof responseData.user_type_id === 'undefined') setError("Login failed: User role missing.");
                    else if (!token) setError("Login failed: Auth token missing.");
                    else setError("Login failed: Incomplete response.");
                    console.error("Manual Login Failed - Missing essential data:", data);
                }
            } else {
                setIsLoading(false);
                const apiMessage = data.message || `Login failed (Status: ${response.status})`;
                if (response.status === 401 || (apiMessage && apiMessage.toLowerCase().includes("invalid credential"))) { setError("Invalid username or password."); }
                else { setError(apiMessage); }
                console.log("Manual Login Failed - Response not OK or status not 0. API Message:", apiMessage);
            }
        } catch (error: any) {
            setIsLoading(false);
            if (error.message?.includes('Network request failed')) { setError('Connection Error: Check network.'); }
            else { setError('An unexpected error occurred during login.'); }
            console.error("Login catch error (Manual):", error);
        }
    };

    // Listen for navigation reset from session expired card
    useEffect(() => {
        const unsubscribe = navigation.addListener('focus', () => {
            setForceShowLogin(false); // reset on focus
        });
        return unsubscribe;
    }, [navigation]);

    // --- Conditional Render based on Auth Check ---
    if (isCheckingAuth && !forceShowLogin) {
        return (
            <SafeAreaView style={[styles.container, styles.loadingContainer]} edges={[]}>
                 <StatusBar style="light" backgroundColor="transparent" translucent={true} />
                 <ImageBackground
                    source={{ uri: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=2070&q=80' }}
                    style={styles.backgroundImage}
                    resizeMode="cover"
                 >
                    <LinearGradient colors={['rgba(0,0,0,0.7)', 'rgba(0,0,0,0.9)']} style={styles.gradient}>
                        <ActivityIndicator animating={true} color={theme.colors.primary} size="large" />
                        <Text style={styles.loadingText}>Checking session...</Text>
                    </LinearGradient>
                 </ImageBackground>
            </SafeAreaView>
        );
    }

    // --- Render Login Form (if isCheckingAuth is false or forceShowLogin is true) ---
    return (
        <SafeAreaView style={styles.container} edges={[]}>
            <StatusBar style="light" backgroundColor="transparent" translucent={true} />
            <ImageBackground
                source={{ uri: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=2070&q=80' }}
                style={styles.backgroundImage}
                resizeMode="cover"
            >
                <LinearGradient colors={['rgba(0,0,0,0.7)', 'rgba(0,0,0,0.9)']} style={styles.gradient}>
                    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.keyboardAvoidingView}>
                        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
                            <View style={styles.logoContainer}>
                                <View style={styles.logoBackground}><MaterialCommunityIcons name="city-variant-outline" size={48} color={theme.colors.primary} /></View>
                                <Text style={styles.appName}>Project Management</Text>
                                <Text style={styles.appTagline}>Inspection & Monitoring</Text>
                            </View>

                            {/* Form Container */}
                            <View style={styles.formContainer}>
                                <Text style={styles.welcomeText}>Login</Text>

                                {error && ( <View style={styles.errorContainer}><MaterialCommunityIcons name="alert-circle-outline" size={20} color={theme.colors.error} /><Text style={styles.errorText}>{error}</Text></View> )}

                                <TextInput label="Username" value={username} onChangeText={setUsername} mode="outlined" style={styles.input} autoCapitalize="none" left={<TextInput.Icon icon="account-outline" color={theme.colors.primary} />} />
                                <TextInput label="Password" value={password} onChangeText={setPassword} secureTextEntry={!passwordVisible} mode="outlined" style={styles.input} right={<TextInput.Icon icon={passwordVisible ? "eye-off-outline" : "eye-outline"} onPress={() => setPasswordVisible(!passwordVisible)} color={theme.colors.primary} />} left={<TextInput.Icon icon="lock-outline" color={theme.colors.primary} />} />

                                <Button mode="contained" onPress={handleLogin} style={styles.loginButton} contentStyle={styles.loginButtonContent} disabled={isLoading} loading={isLoading} labelStyle={styles.loginButtonLabel}>
                                    {isLoading ? 'Logging in...' : 'Login'}
                                </Button>

                                <View style={styles.footerContainer}><Text style={styles.footerText}>Need help? </Text><TouchableOpacity><Text style={styles.signUpText}>Contact Admin</Text></TouchableOpacity></View>
                            </View>
                            {/* End Form */}

                        </ScrollView>
                    </KeyboardAvoidingView>
                </LinearGradient>
            </ImageBackground>
        </SafeAreaView>
    );
};

// --- Styles ---
const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#000000', },
    loadingContainer: {
        justifyContent: 'center',
        alignItems: 'center',
    },
    loadingText: {
        marginTop: 15,
        fontSize: 16,
        color: 'rgba(255, 255, 255, 0.8)',
    },
    backgroundImage: { flex: 1, width: '100%', },
    gradient: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    keyboardAvoidingView: { flex: 1, width: '100%' },
    scrollContent: { flexGrow: 1, justifyContent: 'center', padding: 24, width: '100%' },
    logoContainer: { alignItems: 'center', marginBottom: 30, paddingTop: Platform.OS === 'android' ? (StatusBar.currentHeight || 0) + 20 : 60, },
    logoBackground: { width: 80, height: 80, borderRadius: 40, backgroundColor: 'rgba(255, 255, 255, 0.95)', justifyContent: 'center', alignItems: 'center', marginBottom: 16, elevation: 5, shadowColor: '#FFF', shadowOpacity: 0.3, shadowRadius: 5, },
    appName: { fontSize: 26, fontWeight: 'bold', color: '#FFFFFF', marginBottom: 6, textShadowColor: 'rgba(0, 0, 0, 0.5)', textShadowOffset: {width: 1, height: 1}, textShadowRadius: 2 },
    appTagline: { fontSize: 15, color: 'rgba(255, 255, 255, 0.8)', fontStyle: 'italic' },
    formContainer: { width: '100%', maxWidth: 400, backgroundColor: 'white', borderRadius: 16, padding: 24, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.2, shadowRadius: 12, elevation: 8, },
    welcomeText: { fontSize: 24, fontWeight: 'bold', color: theme.colors.text, marginBottom: 16, textAlign: 'center', },
    errorContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.colors.errorContainer, padding: 10, borderRadius: 8, marginBottom: 16, },
    errorText: { color: theme.colors.onError, marginLeft: 8, flex: 1, fontSize: 14, },
    input: { marginBottom: 16, backgroundColor: 'white', },
    loginButton: { borderRadius: 8, marginBottom: 20, backgroundColor: theme.colors.primary, },
    loginButtonContent: { height: 50, justifyContent: 'center', },
    loginButtonLabel: { fontSize: 16, fontWeight: 'bold'},
    footerContainer: { flexDirection: 'row', justifyContent: 'center', marginTop: 10 },
    footerText: { color: theme.colors.secondary, fontSize: 14, },
    signUpText: { color: theme.colors.primary, fontWeight: 'bold', fontSize: 14 },
});

export default LoginScreen;