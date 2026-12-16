/**
 * Motor bíblico local (mobile): assets embutidos — sem seed IndexedDB.
 */
import { Capacitor } from "@capacitor/core";

export function useLocalBundledBible(): boolean {
  return typeof window !== "undefined" && Capacitor.isNativePlatform();
}
