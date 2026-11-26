
export {};

declare global {
  interface Window {
    nexus: {
      getAppVersion: () => Promise<string>;
    };
  }
}
