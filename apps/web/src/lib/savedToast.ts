// Any save can call flashSaved(); the one <SavedToast /> in the app shell shows "נשמר ✓" for a moment.
export const SAVED_EVENT = 'bills:saved';
export const flashSaved = () => window.dispatchEvent(new Event(SAVED_EVENT));
