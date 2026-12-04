import { StatusBar } from 'expo-status-bar';
import SolicitudesAPI from './src/screens/SolicitudesAPI';

export default function App() {
  return (
    <>
      <SolicitudesAPI />
      <StatusBar style="dark" />
    </>
  );
}
