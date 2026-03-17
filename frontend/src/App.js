import React, { useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import "./App.css";

const quickPrompts = [
  "I want a honeymoon trip in Goa",
  "Suggest something peaceful in Kashmir for 6 days",
  "Adventure trip in Ladakh with friends",
  "Beach trip in Andaman under 25000",
  "Family trip in India under 20000",
  "I want a chill mountain trip for 5 days",
];

const welcomeMessage = () => ({
  id: 1,
  sender: "bot",
  text: "Hi! I’m TripGenie 🌴 Tell me what kind of India trip you want, and I’ll help you find the best tour packages.",
  time: new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  }),
  suggestions: [
    "Romantic trip in Goa",
    "Adventure trip in Ladakh",
    "Budget family trip in India",
  ],
  packages: [],
  extracted: {},
  needsFollowUp: false,
  missingFields: [],
});

function App() {
  const [message, setMessage] = useState("");
  const [chat, setChat] = useState([welcomeMessage()]);
  const [showHero, setShowHero] = useState(true);
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState([]);
  const [favorites, setFavorites] = useState(() => {
    const saved = localStorage.getItem("tripgenie_favorites");
    return saved ? JSON.parse(saved) : [];
  });
  const [compareList, setCompareList] = useState([]);
  const [showCompare, setShowCompare] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [expandedCards, setExpandedCards] = useState({});
  const [activeFilters, setActiveFilters] = useState({
    budget: null,
    duration: null,
    type: null,
  });
  const [streamingBotId, setStreamingBotId] = useState(null);

  const chatRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (chatRef.current) {
      chatRef.current.scrollTo({
        top: chatRef.current.scrollHeight,
        behavior: "smooth",
      });
    }
  }, [chat, loading]);

  useEffect(() => {
    localStorage.setItem("tripgenie_favorites", JSON.stringify(favorites));
  }, [favorites]);

  const formatTime = () =>
    new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });

  const normalizeText = (value) => String(value || "").trim().toLowerCase();

  const getPackageKey = (pkg) => {
    if (pkg?.id) return String(pkg.id);
    return `${pkg?.package_name || ""}-${pkg?.destination || ""}-${pkg?.price_per_person || ""}`;
  };

  const isFavorite = (pkg) => {
    const key = getPackageKey(pkg);
    return favorites.some((item) => getPackageKey(item) === key);
  };

  const toggleFavorite = (pkg) => {
    const key = getPackageKey(pkg);

    setFavorites((prev) => {
      const exists = prev.some((item) => getPackageKey(item) === key);

      if (exists) {
        return prev.filter((item) => getPackageKey(item) !== key);
      }

      return [pkg, ...prev];
    });
  };

  const toggleCompare = (pkg) => {
    const key = getPackageKey(pkg);

    setCompareList((prev) => {
      const exists = prev.some((item) => getPackageKey(item) === key);

      if (exists) {
        return prev.filter((item) => getPackageKey(item) !== key);
      }

      if (prev.length >= 3) return prev;

      return [...prev, pkg];
    });
  };

  const isCompared = (pkg) => {
    const key = getPackageKey(pkg);
    return compareList.some((item) => getPackageKey(item) === key);
  };

  const toggleExpandCard = (pkg) => {
    const key = getPackageKey(pkg);
    setExpandedCards((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const isExpanded = (pkg) => {
    const key = getPackageKey(pkg);
    return !!expandedCards[key];
  };

  const hasUnderstandingData = (extracted = {}) => {
    return Boolean(
      extracted?.destination ||
        extracted?.travel_type ||
        extracted?.duration_days ||
        extracted?.budget ||
        extracted?.best_for ||
        extracted?.season ||
        extracted?.budget_category
    );
  };

  const getUnderstandingItems = (extracted = {}) => {
    const items = [];

    if (extracted?.destination) {
      items.push({ label: "Destination", value: extracted.destination });
    }

    if (extracted?.travel_type) {
      items.push({ label: "Trip Style", value: extracted.travel_type });
    }

    if (extracted?.duration_days) {
      items.push({
        label: "Duration",
        value: `${extracted.duration_days} day${Number(extracted.duration_days) > 1 ? "s" : ""}`,
      });
    }

    if (extracted?.budget) {
      items.push({ label: "Budget", value: `₹${extracted.budget}` });
    }

    if (extracted?.best_for) {
      items.push({ label: "Best For", value: extracted.best_for });
    }

    if (extracted?.season) {
      items.push({ label: "Season", value: extracted.season });
    }

    if (extracted?.budget_category) {
      items.push({ label: "Budget Type", value: extracted.budget_category });
    }

    return items;
  };

  const getWhyThisPackage = (pkg, extracted = {}) => {
    const reasons = [];
    const destination = normalizeText(extracted.destination);

    if (
      extracted.destination &&
      (
        normalizeText(pkg.destination).includes(destination) ||
        normalizeText(pkg.package_name).includes(destination) ||
        (pkg.places_covered || []).some(
          (place) =>
            normalizeText(place?.name).includes(destination) ||
            normalizeText(place?.about).includes(destination)
        )
      )
    ) {
      reasons.push(`matches your preferred destination: ${extracted.destination}`);
    }

    if (
      extracted.travel_type &&
      pkg.travel_type &&
      normalizeText(pkg.travel_type).includes(normalizeText(extracted.travel_type))
    ) {
      reasons.push(`fits your ${normalizeText(extracted.travel_type)} trip style`);
    }

    if (
      extracted.duration_days &&
      pkg.duration_days &&
      Number(pkg.duration_days) === Number(extracted.duration_days)
    ) {
      reasons.push(`fits your ${extracted.duration_days}-day plan`);
    }

    if (
      extracted.budget &&
      pkg.price_per_person &&
      Number(pkg.price_per_person) <= Number(extracted.budget)
    ) {
      reasons.push(`stays within your budget of ₹${extracted.budget}`);
    }

    if (
      extracted.best_for &&
      Array.isArray(pkg.best_for) &&
      pkg.best_for.some(
        (item) => normalizeText(item) === normalizeText(extracted.best_for)
      )
    ) {
      reasons.push(`great for ${extracted.best_for}`);
    }

    if (pkg.match_reason) {
      reasons.push(pkg.match_reason);
    }

    if (reasons.length === 0) {
      reasons.push("it lines up well with the kind of trip you asked for");
    }

    return reasons.slice(0, 3);
  };

  const getPackageScore = (pkg, extracted = {}) => {
    if (pkg.match_score) {
      return {
        score: Number(pkg.match_score),
        label: pkg.match_label || "Good Match",
        summary: pkg.match_reason || "Recommended based on your preferences",
      };
    }

    let score = 50;
    const reasons = [];
    const destination = normalizeText(extracted.destination);

    if (
      extracted.destination &&
      (
        normalizeText(pkg.destination).includes(destination) ||
        normalizeText(pkg.package_name).includes(destination) ||
        (pkg.places_covered || []).some(
          (place) =>
            normalizeText(place?.name).includes(destination) ||
            normalizeText(place?.about).includes(destination)
        )
      )
    ) {
      score += 20;
      reasons.push("destination match");
    }

    if (
      extracted.travel_type &&
      pkg.travel_type &&
      normalizeText(pkg.travel_type).includes(normalizeText(extracted.travel_type))
    ) {
      score += 18;
      reasons.push("travel style match");
    }

    if (
      extracted.duration_days &&
      pkg.duration_days &&
      Number(pkg.duration_days) === Number(extracted.duration_days)
    ) {
      score += 15;
      reasons.push("duration match");
    }

    if (
      extracted.budget &&
      pkg.price_per_person &&
      Number(pkg.price_per_person) <= Number(extracted.budget)
    ) {
      score += 17;
      reasons.push("within budget");
    } else if (
      extracted.budget &&
      pkg.price_per_person &&
      Number(pkg.price_per_person) > Number(extracted.budget)
    ) {
      score -= 10;
    }

    if (Array.isArray(pkg.highlights) && pkg.highlights.length >= 3) {
      score += 5;
      reasons.push("rich itinerary");
    }

    const finalScore = Math.max(45, Math.min(99, score));

    return {
      score: finalScore,
      label:
        finalScore >= 90
          ? "Excellent Fit"
          : finalScore >= 80
          ? "Strong Match"
          : finalScore >= 70
          ? "Good Match"
          : "Recommended",
      summary: reasons.length > 0 ? reasons.join(", ") : "general preference match",
    };
  };

  const buildSmartSuggestions = (data, userText = "") => {
    if (Array.isArray(data?.suggested_questions) && data.suggested_questions.length > 0) {
      return data.suggested_questions.slice(0, 3);
    }

    const lower = normalizeText(userText);

    if (lower.includes("beach") || lower.includes("sea") || lower.includes("island")) {
      return [
        "Beach trip in Goa",
        "Andaman beach package",
        "Relaxing island trip in India",
      ];
    }

    if (
      lower.includes("romantic") ||
      lower.includes("honeymoon") ||
      lower.includes("couple")
    ) {
      return [
        "Honeymoon trip in Goa",
        "Romantic Kashmir package",
        "Couple trip under 20000",
      ];
    }

    if (lower.includes("family")) {
      return [
        "Family trip in India",
        "Family trip under 20000",
        "Cultural family package",
      ];
    }

    if (
      lower.includes("adventure") ||
      lower.includes("trek") ||
      lower.includes("thrill")
    ) {
      return [
        "Adventure trip in Ladakh",
        "Friends trip in Himachal",
        "Road trip in India",
      ];
    }

    return [
      "Budget trip in India",
      "Nature trip in Kashmir",
      "3 day Goa trip",
    ];
  };

  const streamBotReply = ({
    botId,
    replyText,
    packages = [],
    suggestions = [],
    extracted = {},
    needsFollowUp = false,
    missingFields = [],
  }) => {
    setStreamingBotId(botId);

    const text = String(replyText || "");
    const words = text.split(" ");
    let index = 0;

    const interval = setInterval(() => {
      const nextChunk = words.slice(0, index + 1).join(" ");

      setChat((prev) =>
        prev.map((msg) =>
          msg.id === botId
            ? {
                ...msg,
                text: nextChunk,
              }
            : msg
        )
      );

      index += 1;

      if (index >= words.length) {
        clearInterval(interval);

        setChat((prev) =>
          prev.map((msg) =>
            msg.id === botId
              ? {
                  ...msg,
                  text,
                  packages,
                  suggestions,
                  extracted,
                  needsFollowUp,
                  missingFields,
                }
              : msg
          )
        );

        setStreamingBotId(null);
      }
    }, 45);
  };

  const sendMessage = async (customMessage = null) => {
    const finalText = (customMessage ?? message).trim();

    if (!finalText || loading) return;

    const userMessage = {
      id: Date.now(),
      sender: "user",
      text: finalText,
      time: formatTime(),
    };

    const updatedChat = [...chat, userMessage];

    if (showHero) setShowHero(false);

    setChat(updatedChat);
    setMessage("");
    setActiveFilters({
      budget: null,
      duration: null,
      type: null,
    });
    setLoading(true);

    try {
      const res = await axios.post("http://127.0.0.1:8000/chat", {
        message: finalText,
        history: updatedChat.map((m) => ({
          sender: m.sender,
          text: m.text,
        })),
      });

      const botId = Date.now() + 1;
      const replyText =
        res.data?.reply || "I found a few travel options you might like.";

      const placeholderBotMessage = {
        id: botId,
        sender: "bot",
        text: "",
        time: formatTime(),
        packages: [],
        suggestions: [],
        extracted: {},
        needsFollowUp: false,
        missingFields: [],
      };

      setChat((prev) => [...prev, placeholderBotMessage]);

      streamBotReply({
        botId,
        replyText,
        packages: res.data?.recommended_packages || [],
        suggestions: buildSmartSuggestions(res.data, finalText),
        extracted: res.data?.extracted_preferences || {},
        needsFollowUp: res.data?.needs_follow_up || false,
        missingFields: res.data?.missing_fields || [],
      });
    } catch (error) {
      setChat((prev) => [
        ...prev,
        {
          id: Date.now() + 2,
          sender: "bot",
          text: "I couldn’t reach the backend just now. Please check whether FastAPI is running on port 8000, then try again.",
          time: formatTime(),
          suggestions: ["Try again", "Check backend status", "Show sample trips"],
          packages: [],
          extracted: {},
          needsFollowUp: false,
          missingFields: [],
        },
      ]);
      setStreamingBotId(null);
    } finally {
      setLoading(false);
      inputRef.current?.focus();
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter") {
      sendMessage();
    }
  };

  const startNewChat = () => {
    if (chat.length > 1) {
      const firstUserMessage = chat.find((item) => item.sender === "user");
      setHistory((prev) => [
        {
          id: Date.now(),
          title: firstUserMessage?.text || "New conversation",
          messages: chat,
        },
        ...prev,
      ]);
    }

    setChat([welcomeMessage()]);
    setShowHero(true);
    setMessage("");
    setLoading(false);
    setCompareList([]);
    setShowCompare(false);
    setExpandedCards({});
    setActiveFilters({
      budget: null,
      duration: null,
      type: null,
    });
    setStreamingBotId(null);

    setTimeout(() => {
      inputRef.current?.focus();
    }, 0);
  };

  const restoreHistoryChat = (item) => {
    setChat(item.messages);
    setShowHero(false);
    setMessage("");
    setLoading(false);
    setShowCompare(false);
    setStreamingBotId(null);
  };

  const favoriteCountLabel = useMemo(() => {
    if (favorites.length === 0) return "No favorites yet";
    if (favorites.length === 1) return "1 saved package";
    return `${favorites.length} saved packages`;
  }, [favorites]);

  const toggleFilter = (type, value) => {
    setActiveFilters((prev) => ({
      ...prev,
      [type]: prev[type] === value ? null : value,
    }));
  };

  const clearFilters = () => {
    setActiveFilters({
      budget: null,
      duration: null,
      type: null,
    });
  };

  const filterPackages = (packages) => {
    return packages.filter((pkg) => {
      const budgetOk =
        !activeFilters.budget ||
        Number(pkg.price_per_person) <= Number(activeFilters.budget);

      const durationOk =
        !activeFilters.duration ||
        Number(pkg.duration_days) === Number(activeFilters.duration);

      const typeOk =
        !activeFilters.type ||
        normalizeText(pkg.travel_type) === normalizeText(activeFilters.type);

      return budgetOk && durationOk && typeOk;
    });
  };

  const exportChat = () => {
    const lines = chat.map((msg) => {
      let block = `[${msg.time}] ${msg.sender.toUpperCase()}: ${msg.text}`;

      if (msg.packages && msg.packages.length > 0) {
        const packageLines = msg.packages
          .map(
            (pkg, index) =>
              `  ${index + 1}. ${pkg.package_name} | ${pkg.destination} | ₹${pkg.price_per_person} | ${pkg.duration_days || "-"} days | ${pkg.travel_type || "-"}`
          )
          .join("\n");
        block += `\n${packageLines}`;
      }

      return block;
    });

    const content = `TripGenie Chat Export\n\n${lines.join("\n\n")}`;
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "tripgenie-chat.txt";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const shareTripPlan = async () => {
    const packageTexts = chat
      .flatMap((msg) => msg.packages || [])
      .slice(0, 3)
      .map(
        (pkg) =>
          `${pkg.package_name} in ${pkg.destination} for ₹${pkg.price_per_person}`
      )
      .join("\n");

    const recentUserQuery =
      chat.filter((m) => m.sender === "user").slice(-1)[0]?.text || "India trip";

    const summary =
      `TripGenie Travel Plan\n\n` +
      `Recent query: ${recentUserQuery}\n\n` +
      `Top package ideas:\n${packageTexts || "No packages yet."}`;

    try {
      await navigator.clipboard.writeText(summary);
      alert("Trip plan copied to clipboard.");
    } catch (err) {
      alert("Could not copy automatically. Please try again.");
    }
  };

  const copyPackage = async (pkg) => {
    const placesText = (pkg.places_covered || [])
      .map((place) => `- ${place.name}: ${place.about}`)
      .join("\n");

    const inclusionText = (pkg.inclusions || []).map((item) => `- ${item}`).join("\n");
    const highlightText = (pkg.highlights || []).map((item) => `- ${item}`).join("\n");

    const text =
      `${pkg.package_name}\n` +
      `Destination: ${pkg.destination}\n` +
      `Price: ₹${pkg.price_per_person}\n` +
      `Duration: ${pkg.duration_days} days\n` +
      `Type: ${pkg.travel_type}\n` +
      `Season: ${pkg.season || "-"}\n` +
      `Best For: ${(pkg.best_for || []).join(", ") || "-"}\n\n` +
      `Description:\n${pkg.description || "-"}\n\n` +
      `Highlights:\n${highlightText || "-"}\n\n` +
      `Places Covered:\n${placesText || "-"}\n\n` +
      `Inclusions:\n${inclusionText || "-"}`;

    try {
      await navigator.clipboard.writeText(text);
      alert("Package details copied.");
    } catch (err) {
      alert("Could not copy package details.");
    }
  };

  const getMissingFieldLabel = (field) => {
    if (field === "destination") return "Destination";
    if (field === "travel_type") return "Trip Type";
    if (field === "duration_days") return "Duration";
    if (field === "budget") return "Budget";
    return field;
  };

  return (
    <div className="app-container">
      <aside className={`sidebar ${sidebarCollapsed ? "sidebar-collapsed" : ""}`}>
        <div className="sidebar-top">
          <button
            className="sidebar-toggle-btn"
            onClick={() => setSidebarCollapsed((prev) => !prev)}
            title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {sidebarCollapsed ? "☰" : "← Collapse"}
          </button>

          <div className="brand-wrap">
            <div className="brand-logo">✦</div>

            {!sidebarCollapsed && (
              <div>
                <h2 className="sidebar-title">TripGenie</h2>
                <p className="sidebar-tagline">AI travel planner for India</p>
              </div>
            )}
          </div>

          <button className="new-chat-btn" onClick={startNewChat}>
            <span className="btn-icon">＋</span>
            {!sidebarCollapsed && <span>New Chat</span>}
          </button>
        </div>

        {!sidebarCollapsed && (
          <>
            <div className="sidebar-group">
              <div className="sidebar-section-title">
                <span>🕘</span>
                <span>Recent Chats</span>
              </div>

              <div className="history-list">
                {history.length === 0 ? (
                  <div className="sidebar-empty-card">
                    <div className="empty-title">No previous chats yet</div>
                    <div className="empty-subtitle">
                      Start a conversation and it will appear here.
                    </div>
                  </div>
                ) : (
                  history.map((item) => (
                    <button
                      key={item.id}
                      className="history-item"
                      onClick={() => restoreHistoryChat(item)}
                      title={item.title}
                    >
                      <span className="history-dot"></span>
                      <span className="history-item-text">{item.title}</span>
                    </button>
                  ))
                )}
              </div>
            </div>

            <div className="sidebar-group sidebar-bottom-group">
              <div className="sidebar-section-title">
                <span>❤</span>
                <span>Favorites</span>
              </div>

              <div className="favorites-list">
                <div className="sidebar-empty-text">{favoriteCountLabel}</div>

                {favorites.length === 0 ? (
                  <div className="sidebar-empty-card compact">
                    <div className="empty-subtitle">
                      Save packages to quickly access them later.
                    </div>
                  </div>
                ) : (
                  favorites.map((pkg, index) => (
                    <div key={getPackageKey(pkg) || index} className="favorite-item">
                      <div className="favorite-item-top">
                        <span className="favorite-item-title">{pkg.package_name}</span>
                        <button
                          className="favorite-remove-btn"
                          onClick={() => toggleFavorite(pkg)}
                          title="Remove favorite"
                        >
                          ❤
                        </button>
                      </div>

                      <div className="favorite-meta-row">
                        <span>📍 {pkg.destination}</span>
                        <span>₹{pkg.price_per_person}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </>
        )}
      </aside>

      <main className="chat-area">
        <div className="chat-tools-bar">
          {/* <button className="utility-btn" onClick={exportChat}>
            Export Chat
          </button> */}
          <button className="utility-btn" onClick={shareTripPlan}>
            Share Trip Plan
          </button>
          <button className="utility-btn" onClick={clearFilters}>
            Clear Filters
          </button>
        </div>

        {showHero && (
          <>
            <section className="hero-panel">
              <div className="hero-badge">AI Travel Planner</div>
              <h1 className="hero-title">Plan an India trip that actually fits you</h1>
              <p className="hero-subtitle">
                Describe your vibe, destination, duration, season, or budget —
                TripGenie turns it into smart recommendations across India.
              </p>
            </section>

            <div className="quick-prompts">
              {quickPrompts.map((prompt, index) => (
                <button
                  key={index}
                  className="suggestion-btn"
                  onClick={() => sendMessage(prompt)}
                  disabled={loading}
                >
                  {prompt}
                </button>
              ))}
            </div>
          </>
        )}

        <div className="filter-chip-row">
          <button
            className={`filter-chip ${activeFilters.budget === 10000 ? "active" : ""}`}
            onClick={() => toggleFilter("budget", 10000)}
          >
            Under ₹10000
          </button>
          <button
            className={`filter-chip ${activeFilters.budget === 15000 ? "active" : ""}`}
            onClick={() => toggleFilter("budget", 15000)}
          >
            Under ₹15000
          </button>
          <button
            className={`filter-chip ${activeFilters.budget === 20000 ? "active" : ""}`}
            onClick={() => toggleFilter("budget", 20000)}
          >
            Under ₹20000
          </button>
          <button
            className={`filter-chip ${activeFilters.duration === 3 ? "active" : ""}`}
            onClick={() => toggleFilter("duration", 3)}
          >
            3 Days
          </button>
          <button
            className={`filter-chip ${activeFilters.duration === 5 ? "active" : ""}`}
            onClick={() => toggleFilter("duration", 5)}
          >
            5 Days
          </button>
          <button
            className={`filter-chip ${activeFilters.type === "honeymoon" ? "active" : ""}`}
            onClick={() => toggleFilter("type", "honeymoon")}
          >
            Honeymoon
          </button>
          <button
            className={`filter-chip ${activeFilters.type === "adventure" ? "active" : ""}`}
            onClick={() => toggleFilter("type", "adventure")}
          >
            Adventure
          </button>
          <button
            className={`filter-chip ${activeFilters.type === "beach" ? "active" : ""}`}
            onClick={() => toggleFilter("type", "beach")}
          >
            Beach
          </button>
          <button
            className={`filter-chip ${activeFilters.type === "nature" ? "active" : ""}`}
            onClick={() => toggleFilter("type", "nature")}
          >
            Nature
          </button>
        </div>

        <div className="chat-box" ref={chatRef}>
          {chat.map((msg) => (
            <div
              key={msg.id}
              className={`message-row ${msg.sender === "user" ? "user-row" : "bot-row"}`}
            >
              <div
                className={`message-bubble ${
                  msg.sender === "user" ? "user-bubble" : "bot-bubble"
                } ${streamingBotId === msg.id ? "streaming" : ""}`}
              >
                <p className="message-text">
                  {msg.text}
                  {streamingBotId === msg.id && <span className="typing-cursor">|</span>}
                </p>

                <div className="message-time">{msg.time}</div>

                {msg.sender === "bot" &&
                  hasUnderstandingData(msg.extracted) &&
                  !msg.needsFollowUp && (
                    <div className="understanding-card">
                      <div className="understanding-title">✨ TripGenie understood</div>
                      <div className="understanding-grid">
                        {getUnderstandingItems(msg.extracted).map((item) => (
                          <div key={item.label} className="understanding-item">
                            <div className="understanding-label">{item.label}</div>
                            <div className="understanding-value">{item.value}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                {msg.needsFollowUp && msg.missingFields?.length > 0 && (
                  <div className="follow-up-box">
                    <div className="follow-up-heading">Still needed</div>
                    <div className="missing-fields-wrap">
                      {msg.missingFields.map((field) => (
                        <span key={field} className="missing-field-chip">
                          {getMissingFieldLabel(field)}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {msg.packages && msg.packages.length > 0 && (
                  <div className="package-list">
                    {filterPackages(msg.packages).length === 0 ? (
                      <div className="empty-results-card">
                        No packages match the selected filters.
                      </div>
                    ) : (
                      filterPackages(msg.packages)
                        .map((pkg) => ({
                          pkg,
                          scoreData: getPackageScore(pkg, msg.extracted),
                        }))
                        .sort((a, b) => b.scoreData.score - a.scoreData.score)
                        .map(({ pkg, scoreData }, index) => (
                          <div key={pkg.id || index} className="package-card">
                            <div className="package-image-wrap">
                              <img
                                src={pkg.image}
                                alt={pkg.package_name}
                                className="package-image"
                                onError={(e) => {
                                  e.target.src =
                                    "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=1200&auto=format&fit=crop";
                                }}
                              />

                              <button
                                className={`favorite-heart-btn ${
                                  isFavorite(pkg) ? "favorite-heart-active" : ""
                                }`}
                                onClick={() => toggleFavorite(pkg)}
                                title={
                                  isFavorite(pkg)
                                    ? "Remove from favorites"
                                    : "Save to favorites"
                                }
                              >
                                {isFavorite(pkg) ? "❤" : "♡"}
                              </button>
                            </div>

                            <div className="package-body">
                              <h3>{pkg.package_name}</h3>

                              <p className="package-destination">📍 {pkg.destination}</p>

                              <div className="package-price">₹{pkg.price_per_person}</div>

                              <div className="ranking-badge">
                                {index === 0
                                  ? "Best Match"
                                  : index === 1
                                  ? "Popular"
                                  : "Recommended"}
                              </div>

                              <div className="ai-score-box">
                                <div className="ai-score-meta">
                                  <div className="ai-score-label">AI Match Score</div>
                                  <div className="ai-score-summary">
                                    {scoreData.label} • {scoreData.summary}
                                  </div>
                                </div>
                                <div className="ai-score-circle">{scoreData.score}</div>
                              </div>

                              {pkg.duration_days && (
                                <p className="package-meta-line">⏳ {pkg.duration_days} days</p>
                              )}

                              {pkg.travel_type && (
                                <p className="package-meta-line">🧳 {pkg.travel_type}</p>
                              )}

                              {pkg.season && (
                                <p className="package-meta-line">🌤 Best season: {pkg.season}</p>
                              )}

                              {pkg.best_for && pkg.best_for.length > 0 && (
                                <p className="package-meta-line">
                                  👥 Best for: {pkg.best_for.join(", ")}
                                </p>
                              )}

                              <p className="package-description">{pkg.description}</p>

                              <div className="why-package-box">
                                <div className="why-package-title">Why this package?</div>
                                <ul className="why-package-list">
                                  {getWhyThisPackage(pkg, msg.extracted).map(
                                    (reason, reasonIndex) => (
                                      <li key={reasonIndex}>{reason}</li>
                                    )
                                  )}
                                </ul>
                              </div>

                              <div className="package-highlights-block">
                                <div className="package-section-title">Top Highlights</div>
                                <div className="tag-list">
                                  {(pkg.highlights || []).slice(0, 5).map((item, i) => (
                                    <span key={i} className="mini-tag">
                                      {item}
                                    </span>
                                  ))}
                                </div>
                              </div>

                              {isExpanded(pkg) && (
                                <>
                                  {pkg.places_covered && pkg.places_covered.length > 0 && (
                                    <div className="package-extra-block">
                                      <div className="package-section-title">Places Covered</div>
                                      <div className="places-list">
                                        {pkg.places_covered.map((place, i) => (
                                          <div key={i} className="place-item">
                                            <div className="place-name">{place.name}</div>
                                            <div className="place-about">{place.about}</div>
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                  )}

                                  {pkg.inclusions && pkg.inclusions.length > 0 && (
                                    <div className="package-extra-block">
                                      <div className="package-section-title">Inclusions</div>
                                      <div className="tag-list">
                                        {pkg.inclusions.map((item, i) => (
                                          <span key={i} className="mini-tag">
                                            {item}
                                          </span>
                                        ))}
                                      </div>
                                    </div>
                                  )}

                                  {pkg.tags && pkg.tags.length > 0 && (
                                    <div className="package-extra-block">
                                      <div className="package-section-title">Tags</div>
                                      <div className="tag-list">
                                        {pkg.tags.map((item, i) => (
                                          <span key={i} className="mini-tag soft">
                                            {item}
                                          </span>
                                        ))}
                                      </div>
                                    </div>
                                  )}
                                </>
                              )}

                              <div className="package-actions-row">
                                <button
                                  className={`compare-btn ${
                                    isCompared(pkg) ? "compare-btn-active" : ""
                                  }`}
                                  onClick={() => toggleCompare(pkg)}
                                >
                                  {isCompared(pkg) ? "Remove from Compare" : "Compare"}
                                </button>

                                <button
                                  className="secondary-action-btn"
                                  onClick={() => toggleExpandCard(pkg)}
                                >
                                  {isExpanded(pkg) ? "Show Less" : "View Details"}
                                </button>

                                <button
                                  className="secondary-action-btn"
                                  onClick={() => copyPackage(pkg)}
                                >
                                  Copy Package
                                </button>
                              </div>
                            </div>
                          </div>
                        ))
                    )}
                  </div>
                )}

                {msg.suggestions && msg.suggestions.length > 0 && (
                  <div className="suggestion-row">
                    {msg.suggestions.map((suggestion, index) => (
                      <button
                        key={index}
                        className="suggestion-btn"
                        onClick={() => sendMessage(suggestion)}
                        disabled={loading}
                      >
                        {suggestion}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}

          {loading && (
            <div className="message-row bot-row">
              <div className="message-bubble bot-bubble typing-bubble">
                <div className="typing-header">TripGenie is thinking...</div>
                <div className="typing">
                  <span></span>
                  <span></span>
                  <span></span>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="input-area">
          <input
            ref={inputRef}
            className="chat-input"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Try: I want a peaceful 5-day trip in Kashmir under 20000"
          />

          <button className="send-btn" onClick={() => sendMessage()} disabled={loading}>
            {loading ? "Sending..." : "Send"}
          </button>
        </div>
      </main>

      {compareList.length > 0 && (
        <div className="compare-bar">
          <span>{compareList.length} package(s) selected</span>

          <button className="compare-open-btn" onClick={() => setShowCompare(true)}>
            Compare
          </button>
        </div>
      )}

      {showCompare && (
        <div className="compare-modal">
          <div className="compare-container">
            <h2>Package Comparison</h2>

            <div className="compare-grid">
              {compareList.map((pkg, index) => (
                <div key={getPackageKey(pkg) || index} className="compare-card">
                  <img
                    src={pkg.image}
                    alt={pkg.package_name}
                    onError={(e) => {
                      e.target.src =
                        "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=1200&auto=format&fit=crop";
                    }}
                  />

                  <div className="compare-card-body">
                    <h3>{pkg.package_name}</h3>

                    <p>
                      <b>Destination:</b> {pkg.destination || "—"}
                    </p>

                    <p>
                      <b>Price:</b> ₹{pkg.price_per_person || "—"}
                    </p>

                    <p>
                      <b>Duration:</b> {pkg.duration_days ? `${pkg.duration_days} days` : "—"}
                    </p>

                    <p>
                      <b>Type:</b> {pkg.travel_type || "—"}
                    </p>

                    <p>
                      <b>Season:</b> {pkg.season || "—"}
                    </p>

                    <p>
                      <b>Best For:</b> {(pkg.best_for || []).join(", ") || "—"}
                    </p>

                    <p>
                      <b>Description:</b> {pkg.description || "—"}
                    </p>

                    {pkg.highlights && pkg.highlights.length > 0 && (
                      <div className="compare-highlights">
                        <b>Highlights:</b>
                        <ul>
                          {pkg.highlights.map((item, i) => (
                            <li key={i}>{item}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {pkg.inclusions && pkg.inclusions.length > 0 && (
                      <div className="compare-highlights">
                        <b>Inclusions:</b>
                        <ul>
                          {pkg.inclusions.map((item, i) => (
                            <li key={i}>{item}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {pkg.places_covered && pkg.places_covered.length > 0 && (
                      <div className="compare-highlights">
                        <b>Places Covered:</b>
                        <ul>
                          {pkg.places_covered.map((place, i) => (
                            <li key={i}>
                              <b>{place.name}:</b> {place.about}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <button className="compare-close-btn" onClick={() => setShowCompare(false)}>
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;