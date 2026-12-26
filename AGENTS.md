# Expo & React Native Development Rules

## Tech Stack & Architecture
- **Framework**: Expo SDK (Managed Workflow) with TypeScript (`strict: true`).
- **Routing**: Always use `expo-router` (file-based routing in `app/`). Do not install or use `@react-navigation/native` directly unless required by a specific plugin.
- **Styling**: Use NativeWind (Tailwind CSS) or `StyleSheet.create`. Ensure responsive layouts using `SafeAreaView` from `react-native-safe-area-context`.
- **Icons & Media**: Use `@expo/vector-icons` and `expo-image` instead of standard React Native `<Image />`.

## Package Management & Commands
- **Install Packages**: ALWAYS run `npx expo install <package-name>` instead of `npm install` or `yarn add` to ensure SDK version compatibility.
- **Type Check**: Run `npx tsc --noEmit` after modifying TypeScript files to verify zero type errors.
- **Linting**: Run `npx expo lint` before finishing tasks.

## Coding Standards
- Prefer functional components with explicit TypeScript prop interfaces.
- Avoid `any` types; define strict types for API responses and route params (`useLocalSearchParams<{ id: string }>() `).
- Keep platform-specific logic clean using `Platform.OS` or `.android.tsx` / `.ios.tsx` file extensions when necessary.
## Firebase Integration Rules (Expo Managed Workflow)
- **SDK Choice**: Use the official modular `firebase` JS SDK (`firebase/app`, `firebase/auth`, `firebase/firestore`, `firebase/storage`) for Expo Go compatibility. Do NOT install `@react-native-firebase/*` unless explicitly instructed to use custom Dev Builds.
- **Modular v9+ Syntax ONLY**: Always import standalone functions (e.g., `collection()`, `doc()`, `getDocs()`, `onSnapshot()`, `signInWithEmailAndPassword()`). Never use legacy namespaced syntax (`firebase.firestore()`, `firebase.auth()`).
- **Auth Persistence**: In `firebaseConfig.ts`, always initialize Auth with `initializeAuth` and `getReactNativePersistence(AsyncStorage)` from `@react-native-async-storage/async-storage` so user sessions persist across app restarts.
- **Environment Variables**: Always load Firebase credentials via `process.env.EXPO_PUBLIC_FIREBASE_*`. Never hardcode API keys or project IDs in source files.
- **Firestore Type Safety**: Use `FirestoreDataConverter` or explicit generic types (`collection(db, 'users') as CollectionReference<UserProfile>`) when querying Firestore to maintain strict TypeScript safety.
- **Cleanup Listeners**: Always unsubscribe from `onSnapshot` and `onAuthStateChanged` inside `useEffect` cleanup functions to prevent memory leaks.
