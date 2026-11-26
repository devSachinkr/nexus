
import { useEffect, useState } from "react";

function App() {
  const [version, setVersion] = useState("Loading...");

  useEffect(() => {
    window.nexus
      .getAppVersion()
      .then(setVersion)
      .catch(() => setVersion("Unavailable"));
  }, []);

  return (
    <main className="app">
      <div className="glow glow-one" />
      <div className="glow glow-two" />

      <section className="welcome">
        <div className="logo">N</div>

        <p className="eyebrow">LOCAL-FIRST AI DEVELOPMENT PLATFORM</p>

        <h1>
          Welcome to <span>NEXUS</span>
        </h1>

        <p className="description">
          Your AI-powered development workspace.
          Build, design and create without limits on your creativity.
        </p>

        <div className="status">
          <span className="status-dot" />
          Desktop engine connected
        </div>

        <p className="version">Version {version}</p>
      </section>
    </main>
  );
}

export default App;
