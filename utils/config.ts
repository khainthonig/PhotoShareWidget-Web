import Constants from 'expo-constants';

export const CLOUDINARY_CONFIG = {
  cloudName: Constants.expoConfig?.extra?.CLOUDINARY_CLOUD_NAME || 'djlojsxld',
  uploadPreset: Constants.expoConfig?.extra?.CLOUDINARY_UPLOAD_PRESET || 'ml_default',
};

export { firebaseConfig } from '../firebaseConfig';