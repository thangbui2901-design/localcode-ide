import React from 'react';

interface GoogleDriveLogoProps {
  size?: number;
  className?: string;
}

/** Crisp Google Drive 4-color triangle emblem */
export const GoogleDriveLogo: React.FC<GoogleDriveLogoProps> = ({ size = 16, className = '' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 87.3 78"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M6.6 66.85L10.45 73.5C11.25 74.9 12.4 76 13.75 76.8L27.5 53H0C0 54.6 0.4 56.15 1.2 57.55L6.6 66.85Z"
      fill="#0066DA"
    />
    <path
      d="M43.65 25L29.9 1.2C28.55 2 27.4 3.1 26.6 4.5L1.2 48.45C0.4 49.85 0 51.4 0 53H27.5L43.65 25Z"
      fill="#00AC47"
    />
    <path
      d="M73.55 76.8C74.9 76 76.05 74.9 76.85 73.5L78.45 70.75L86.1 57.55C86.9 56.15 87.3 54.6 87.3 53H59.8L65.65 64.5L73.55 76.8Z"
      fill="#EA4335"
    />
    <path
      d="M43.65 25L57.4 1.2C56.05 0.4 54.5 0 52.9 0H34.4C32.8 0 31.25 0.45 29.9 1.2L43.65 25Z"
      fill="#00832D"
    />
    <path
      d="M59.8 53H27.5L13.75 76.8C15.1 77.6 16.65 78 18.25 78H69.05C70.65 78 72.2 77.55 73.55 76.8L59.8 53Z"
      fill="#2684FC"
    />
    <path
      d="M73.4 26.5L60.7 4.5C59.9 3.1 58.75 2 57.4 1.2L43.65 25L59.8 53H87.25C87.25 51.4 86.85 49.85 86.05 48.45L73.4 26.5Z"
      fill="#FFBA00"
    />
  </svg>
);
