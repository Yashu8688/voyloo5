import React, { useEffect, useState } from "react";
import Header from "../components/Header";
import BottomNav from "../components/BottomNav";
import axios from "axios";

// Temporary sample data
const sampleNews = [
    {
        title: "USCIS Issues Policy Memorandum on H-1B Petitions",
        summary: "USCIS has issued a policy memorandum clarifying the requirements for H-1B petitions, including the definition of specialty occupation and employer-employee relationships.",
        url: "https://www.uscis.gov/newsroom/news-releases/uscis-issues-policy-memorandum-on-h-1b-petitions",
        source: "USCIS News",
        date: new Date().toISOString(),
    },
    {
        title: "DHS Announces Extension of TPS for Venezuela",
        summary: "The Department of Homeland Security announced an 18-month extension and redesignation of Temporary Protected Status (TPS) for Venezuela.",
        url: "https://www.dhs.gov/news/2024/10/11/dhs-announces-18-month-extension-and-redesignation-temporary-protected-status-venezuela",
        source: "DHS News",
        date: new Date(Date.now() - 86400000).toISOString(), // Yesterday
    },
    {
        title: "USCIS Issues Guidance on EB-5 Immigrant Investor Program",
        summary: "USCIS has issued updated guidance on the EB-5 Immigrant Investor Program, including changes to investment amounts and regional center requirements.",
        url: "https://www.uscis.gov/newsroom/news-releases/uscis-issues-guidance-on-eb-5-immigrant-investor-program",
        source: "USCIS News",
        date: new Date(Date.now() - 2 * 86400000).toISOString(),
    },
    {
        title: "USCIS Expands Premium Processing for Certain F-1 Students",
        summary: "U.S. Citizenship and Immigration Services today announced the expansion of premium processing for F-1 students seeking Optional Practical Training (OPT) and STEM OPT extensions.",
        url: "https://www.uscis.gov/newsroom/news-releases/uscis-expands-premium-processing-for-certain-f-1-students-seeking-opt-and-stem-opt-extensions",
        source: "USCIS News",
        date: new Date(Date.now() - 3 * 86400000).toISOString(),
    },
    {
        title: "USCIS Updates Guidance on Interview Waivers for Conditional Permanent Residents",
        summary: "USCIS updated its policy guidance regarding interview waivers for certain family-based conditional permanent residents.",
        url: "https://www.uscis.gov/newsroom/alerts/uscis-updates-guidance-on-interview-waivers-for-conditional-permanent-residents",
        source: "USCIS News",
        date: new Date(Date.now() - 5 * 86400000).toISOString(),
    },
    {
        title: "USCIS Clarifies Guidance on L-1 Petitions",
        summary: "New guidance clarifies how USCIS evaluates evidence for L-1 petitions, particularly for specialized knowledge workers.",
        url: "https://www.uscis.gov/newsroom/alerts/uscis-clarifies-guidance-on-l-1-petitions",
        source: "USCIS News",
        date: new Date(Date.now() - 7 * 86400000).toISOString(),
    },
    {
        title: "USCIS Alert: Advance Parole Document Production Delays",
        summary: "USCIS has noted processing delays for Advance Parole documents (Form I-512L). Applicants are advised to file well in advance of planned travel.",
        url: "https://www.uscis.gov/newsroom/alerts/uscis-alert-advance-parole-document-production-delays",
        source: "USCIS News",
        date: new Date(Date.now() - 10 * 86400000).toISOString(),
    },
    {
        title: "USCIS Launches STEM OPT Hub on Website",
        summary: "A new section on the USCIS website provides comprehensive information for F-1 students, employers, and school officials on the STEM OPT extension.",
        url: "https://www.uscis.gov/newsroom/news-releases/uscis-launches-stem-opt-hub-on-website",
        source: "USCIS News",
        date: new Date(Date.now() - 12 * 86400000).toISOString(),
    },
     {
        title: "Passport Application Processing Times Updated",
        summary: "The Department of State has updated the processing times for U.S. passport applications. Routine processing is now estimated at 10-13 weeks.",
        url: "https://travel.state.gov/content/travel/en/passports/how-apply/processing-times.html",
        source: "State Department",
        date: new Date(Date.now() - 14 * 86400000).toISOString(),
    }
];

const ImmigrationNews = () => {
  const [newsData, setNewsData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [modalLoading, setModalLoading] = useState(false);
  const [articleData, setArticleData] = useState(null);

  useEffect(() => {
    const fetchNews = async () => {
      try {
        // IMPORTANT: Replace with your actual cloud function URL
        const response = await axios.get("https://us-central1-voyloo-190a9.cloudfunctions.net/getUSCISNews");
        if (response.data.news && response.data.news.length > 0) {
            setNewsData(response.data.news);
        } else {
            // If no news is fetched, use the sample data
            setNewsData(sampleNews);
        }
      } catch (error) {
        console.error("Error fetching USCIS news:", error);
        // If there's an error, use the sample data
        setNewsData(sampleNews);
      } finally {
        setLoading(false);
      }
    };

    fetchNews();
  }, []);

  /* Restore notification preference */
  useEffect(() => {
    const saved = localStorage.getItem("newsNotifications");
    if (saved === "disabled") setNotificationsEnabled(false);
  }, []);

  const toggleNotifications = () => {
    const newState = !notificationsEnabled;
    setNotificationsEnabled(newState);
    localStorage.setItem(
      "newsNotifications",
      newState ? "enabled" : "disabled"
    );
  };
  
  const formatDate = (dateString) => {
    if (!dateString) return "N/A";
    const options = { year: 'numeric', month: 'long', day: 'numeric' };
    return new Date(dateString).toLocaleDateString(undefined, options);
  }

  const handleReadMore = async (url) => {
    setShowModal(true);
    setModalLoading(true);
    setArticleData(null);

    try {
      const response = await axios.post("https://us-central1-voyloo-190a9.cloudfunctions.net/getArticleContent", { url });
      setArticleData(response.data.article);
    } catch (error) {
      console.error("Error fetching article content:", error);
      if (error.response?.status === 404) {
        setArticleData({ title: "Article Not Available", content: "This article is no longer available or the link may be outdated.", summary: "" });
      } else {
        setArticleData({ title: "Error", content: "Failed to load article content. Please try again later.", summary: "" });
      }
    } finally {
      setModalLoading(false);
    }
  };

  const closeModal = () => {
    setShowModal(false);
    setArticleData(null);
  };

  return (
    <>
      <Header />
      <style>{`
        :root {
          --primary: #4F6EF7;
          --accent: #6C6FF5;
          --soft-bg: #F4F8FF;
          --card-bg: #FFFFFF;
          --border: #E3EBF5;
          --text: #1F2937;
          --muted: #6B7280;
          --verified: #22C55E;
        }

        * {
          box-sizing: border-box;
          font-family: Inter, system-ui, sans-serif;
        }

        body {
          margin: 0;
          background: linear-gradient(180deg, #ffffff, var(--soft-bg));
          color: var(--text);
        }

        main {
          max-width: 900px;
          margin: auto;
          padding: 30px 20px 40px;
        }

        h1 {
          text-align: center;
          color: var(--primary);
          margin-bottom: 6px;
        }

        .subtitle {
          text-align: center;
          color: var(--muted);
          margin-bottom: 24px;
        }
        
        .loading-container, .no-news-container {
            text-align: center;
            padding: 50px 20px;
            color: var(--muted);
        }

        .notify-card {
          max-width: 420px;
          margin: 0 auto 30px;
          background: var(--card-bg);
          border: 1px solid var(--border);
          border-radius: 14px;
          padding: 16px;
          display: flex;
          justify-content: space-between;
          align-items: center;
        }

        .notify-left {
          display: flex;
          gap: 12px;
          align-items: center;
        }

        .notify-icon {
          width: 36px;
          height: 36px;
          border-radius: 50%;
          background: var(--accent);
          color: white;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .toggle {
          width: 44px;
          height: 24px;
          background: #CBD5E1;
          border-radius: 999px;
          position: relative;
          cursor: pointer;
        }

        .toggle::after {
          content: "";
          width: 18px;
          height: 18px;
          background: white;
          border-radius: 50%;
          position: absolute;
          top: 3px;
          left: 3px;
          transition: 0.3s;
        }

        .toggle.active {
          background: var(--primary);
        }

        .toggle.active::after {
          left: 23px;
        }

        .stats {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(220px,1fr));
          gap: 16px;
          margin-bottom: 26px;
        }

        .stat {
          background: var(--card-bg);
          border: 1px solid var(--border);
          border-radius: 14px;
          padding: 18px;
          display: flex;
          gap: 14px;
          align-items: center;
        }

        .stat-icon {
          width: 44px;
          height: 44px;
          border-radius: 50%;
          background: #EEF2FF;
          display: flex;
          align-items: center;
          justify-content: center;
          font-weight: 700;
          color: var(--primary);
        }

        .news-card {
          background: var(--card-bg);
          border: 1px solid var(--border);
          border-radius: 18px;
          padding: 26px;
          margin-bottom: 22px;
        }

        .card-top {
          display: flex;
          gap: 14px;
          margin-bottom: 14px;
        }

        .card-icon {
          width: 42px;
          height: 42px;
          border-radius: 50%;
          background: var(--primary);
          color: white;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .badges {
          display: flex;
          gap: 8px;
          align-items: center;
          margin-bottom: 6px;
        }

        .badge {
          font-size: 13px;
          font-weight: 600;
          padding: 3px 10px;
          border-radius: 999px;
          background: #EEF2FF;
          color: var(--primary);
        }
        
        .news-source {
            font-size: 13px;
            font-weight: 600;
            color: var(--verified);
        }

        .news-title {
          font-size: 18px;
          font-weight: 700;
          margin-bottom: 10px;
          color: var(--text);
        }
        
        .news-title-link {
            text-decoration: none;
            color: inherit;
        }
        .news-title-link:hover {
            text-decoration: underline;
        }

        .news-desc {
          color: var(--muted);
          line-height: 1.6;
          margin-bottom: 16px;
        }

        .news-footer {
          display: flex;
          justify-content: space-between;
          font-size: 13px;
          color: var(--muted);
          border-top: 1px solid var(--border);
          padding-top: 12px;
          margin-top: 16px;
        }
      `}</style>

      <main>
        <h1>Latest Immigration News</h1>
        <p className="subtitle">
          Stay updated with the latest visa, immigration, and policy changes from USCIS.
        </p>

        <div className="notify-card">
          <div className="notify-left">
            <div className="notify-icon">🔔</div>
            <div>
              <strong>News Notifications</strong>
              <br />
              <small style={{ color: "#6B7280" }}>
                Get notified of important updates
              </small>
            </div>
          </div>
          <div
            className={"toggle " + (notificationsEnabled ? "active" : "")}
            onClick={toggleNotifications}
          />
        </div>

        {loading ? (
          <div className="loading-container">
            <p>Loading news...</p>
          </div>
        ) : newsData.length > 0 ? (
          newsData.map((n, i) => (
            <div className="news-card" key={i}>
              <div className="card-top">
                <div className="card-icon">🛡</div>
                <div>
                  <div className="badges">
                    <span className="news-source">✔ {n.source || "USCIS News"}</span>
                  </div>
                  <a href={n.url} target="_blank" rel="noopener noreferrer" className="news-title-link">
                    <div className="news-title">{n.title}</div>
                  </a>
                </div>
              </div>
  
              <div className="news-desc">{n.summary}</div>
  
              <div className="news-footer">
                <span>📅 {formatDate(n.date)}</span>
                <button onClick={() => handleReadMore(n.url)} style={{ background: 'none', border: 'none', color: 'var(--primary)', cursor: 'pointer', textDecoration: 'underline' }}>Read More</button>
              </div>
            </div>
          ))
        ) : (
          <div className="no-news-container">
            <p>No relevant news articles found at the moment. Please check back later.</p>
          </div>
        )}
      </main>

      {showModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000
        }}>
          <div style={{
            background: 'var(--card-bg)',
            borderRadius: '18px',
            padding: '30px',
            maxWidth: '800px',
            maxHeight: '80vh',
            overflowY: 'auto',
            position: 'relative',
            width: '90%'
          }}>
            <button
              onClick={closeModal}
              style={{
                position: 'absolute',
                top: '15px',
                right: '15px',
                background: 'none',
                border: 'none',
                fontSize: '24px',
                cursor: 'pointer',
                color: 'var(--muted)'
              }}
            >
              ×
            </button>

            {modalLoading ? (
              <div style={{ textAlign: 'center', padding: '50px' }}>
                <p>Loading article content...</p>
              </div>
            ) : articleData ? (
              <div>
                <h2 style={{ color: 'var(--primary)', marginBottom: '15px' }}>{articleData.title}</h2>
                {articleData.summary && (
                  <p style={{ color: 'var(--muted)', fontStyle: 'italic', marginBottom: '20px' }}>
                    {articleData.summary}
                  </p>
                )}
                <div style={{ lineHeight: '1.6', color: 'var(--text)' }}>
                  {articleData.content.split('\n').map((paragraph, index) => (
                    <p key={index} style={{ marginBottom: '15px' }}>{paragraph}</p>
                  ))}
                </div>
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: '50px' }}>
                <p>No content available.</p>
              </div>
            )}
          </div>
        </div>
      )}

      <BottomNav />
    </>
  );
};

export default ImmigrationNews;