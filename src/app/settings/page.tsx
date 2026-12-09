import SettingsForm from "./SettingsForm";

export const metadata = { title: "Settings · GameDay Tracker" };

export default function SettingsPage() {
  return (
    <>
      <h1>Settings</h1>
      <p className="lede">Your display name and fantasy scoring format.</p>
      <SettingsForm />
    </>
  );
}
