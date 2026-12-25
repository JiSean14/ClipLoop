import { Alert } from 'react-native';

/** For everything that needs the server or the stores, until build steps 6 to 11. */
export const notConnected = () =>
  Alert.alert('Not connected in this test version', 'Nothing is charged, and recording is not limited.');
