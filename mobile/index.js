// Custom Expo entry: import the background-task/notification setup before
// expo-router so TaskManager.defineTask() runs in headless background contexts.
import './src/services/friendsNotifications';
import 'expo-router/entry';
