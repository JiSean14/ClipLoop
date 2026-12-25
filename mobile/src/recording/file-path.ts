import type { File } from 'expo-file-system';

/** The camera and `video-tools` take plain paths, not `file://` addresses. */
export const pathOf = (file: File) => decodeURIComponent(file.uri.replace(/^file:\/\//, ''));
