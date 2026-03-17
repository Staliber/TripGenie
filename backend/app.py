from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List, Optional, Dict, Any
import json
import os
import re

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class MessageItem(BaseModel):
    sender: str
    text: str


class ChatRequest(BaseModel):
    message: str
    history: Optional[List[MessageItem]] = []


BASE_DIR = os.path.dirname(os.path.abspath(__file__))
PACKAGES_PATH = os.path.join(BASE_DIR, "packages.json")

with open(PACKAGES_PATH, "r", encoding="utf-8") as f:
    PACKAGES = json.load(f)


def normalize(value: Any) -> str:
    return str(value or "").strip().lower()


def unique_sorted_longest(items):
    cleaned = list(
        {
            str(item).strip()
            for item in items
            if str(item).strip()
        }
    )
    return sorted(cleaned, key=len, reverse=True)


DESTINATIONS = unique_sorted_longest(
    [pkg.get("destination", "") for pkg in PACKAGES]
)

PLACE_NAMES = unique_sorted_longest(
    [
        place.get("name", "")
        for pkg in PACKAGES
        for place in pkg.get("places_covered", [])
    ]
)

PACKAGE_NAMES = unique_sorted_longest(
    [pkg.get("package_name", "") for pkg in PACKAGES]
)

TRAVEL_TYPE_KEYWORDS = {
    "honeymoon": [
        "honeymoon", "romantic", "couple", "love", "partner"
    ],
    "beach": [
        "beach", "sea", "island", "coast", "coastal", "shore"
    ],
    "adventure": [
        "adventure", "trek", "trekking", "thrill", "rafting", "camping",
        "paragliding", "hiking", "roadtrip", "road trip", "bike trip"
    ],
    "nature": [
        "nature", "mountain", "mountains", "hill", "hill station",
        "waterfall", "waterfalls", "forest", "scenic", "lake", "valley"
    ],
    "relaxation": [
        "relax", "relaxing", "peaceful", "calm", "chill", "quiet",
        "houseboat", "spa", "backwater", "backwaters", "retreat"
    ],
    "culture": [
        "culture", "cultural", "history", "heritage",
        "fort", "palace", "museum", "architecture", "royal"
    ],
    "historical": [
        "history", "historical", "monument", "taj mahal", "fort",
        "palace", "heritage", "mughal", "old city"
    ],
    "spiritual": [
        "spiritual", "temple", "pilgrimage", "holy", "religious",
        "ghat", "aarti", "darshan"
    ],
    "family": [
        "family", "kids", "children", "parents"
    ],
}

BEST_FOR_KEYWORDS = {
    "couples": ["couple", "couples", "romantic", "honeymoon", "partner"],
    "friends": ["friends", "group", "buddies", "gang"],
    "families": ["family", "families", "kids", "children", "parents"],
    "solo": ["solo", "alone", "myself"],
}

SEASON_KEYWORDS = {
    "winter": ["winter", "december", "january", "february", "snow"],
    "summer": ["summer", "april", "may", "june"],
    "monsoon": ["monsoon", "rain", "rainy", "july", "august"],
    "spring": ["spring", "march"],
    "autumn": ["autumn", "october", "november"],
}

BUDGET_CATEGORY_HINTS = {
    "budget": ["cheap", "low budget", "budget", "affordable", "economical"],
    "mid": ["mid", "moderate", "normal budget", "medium budget"],
    "premium": ["luxury", "premium", "expensive", "high-end", "high end"],
}

SHORT_FOLLOWUP_PATTERNS = [
    r"^\d+\s*days?$",
    r"^under\s*₹?\s*\d+$",
    r"^below\s*₹?\s*\d+$",
    r"^₹?\s*\d+$",
]


def extract_budget(text: str) -> Optional[int]:
    budget_patterns = [
        r"under\s*₹?\s*(\d+)",
        r"below\s*₹?\s*(\d+)",
        r"budget\s*₹?\s*(\d+)",
        r"₹\s*(\d+)",
        r"(\d+)\s*budget",
    ]
    for pattern in budget_patterns:
        match = re.search(pattern, text, re.IGNORECASE)
        if match:
            return int(match.group(1))
    return None


def extract_duration(text: str) -> Optional[int]:
    patterns = [
        r"(\d+)\s*days?",
        r"(\d+)\s*day trip",
        r"for\s*(\d+)\s*days?",
    ]
    for pattern in patterns:
        match = re.search(pattern, text, re.IGNORECASE)
        if match:
            return int(match.group(1))
    return None


# def extract_destination(text: str) -> Optional[str]:
#     lower_text = normalize(text)

#     for place in PLACE_NAMES:
#         if normalize(place) in lower_text:
#             return place

#     for dest in DESTINATIONS:
#         if normalize(dest) in lower_text:
#             return dest

#     for package_name in PACKAGE_NAMES:
#         if normalize(package_name) in lower_text:
#             return package_name

#     return None

def extract_destination(text: str) -> Optional[str]:
    """
    Detect destination from user message.
    Works for inputs like:
    'trip to goa'
    'goa beach trip'
    'honeymoon in manali'
    """

    lower_text = normalize(text)

    # 1️⃣ Check known destinations from dataset
    for dest in DESTINATIONS:
        dest_lower = normalize(dest)

        if dest_lower and dest_lower in lower_text:
            return dest

    # 2️⃣ Check places mentioned inside packages
    for place in PLACE_NAMES:
        place_lower = normalize(place)

        if place_lower and place_lower in lower_text:
            return place

    # 3️⃣ Check package names
    for pkg in PACKAGE_NAMES:
        pkg_lower = normalize(pkg)

        if pkg_lower and pkg_lower in lower_text:
            return pkg

    # 4️⃣ Fallback list of popular Indian destinations
    COMMON_DESTINATIONS = [
        "goa",
        "manali",
        "ladakh",
        "kashmir",
        "munnar",
        "jaipur",
        "agra",
        "varanasi",
        "rishikesh",
        "andaman",
        "coorg",
        "ooty",
        "shimla",
        "darjeeling",
        "kerala",
        "alleppey",
        "thekkady",
        "varkala",
        "udaipur",
        "jaisalmer",
        "leh",
        "tawang"
    ]

    for place in COMMON_DESTINATIONS:
        if place in lower_text:
            return place.title()

    return None


def extract_travel_type(text: str) -> Optional[str]:
    lower_text = normalize(text)

    for travel_type, words in TRAVEL_TYPE_KEYWORDS.items():
        for word in words:
            if word in lower_text:
                return travel_type

    return None


def extract_best_for(text: str) -> Optional[str]:
    lower_text = normalize(text)

    for group, words in BEST_FOR_KEYWORDS.items():
        for word in words:
            if word in lower_text:
                return group

    return None


def extract_season(text: str) -> Optional[str]:
    lower_text = normalize(text)

    for season, words in SEASON_KEYWORDS.items():
        for word in words:
            if word in lower_text:
                return season

    return None


def extract_budget_category(text: str) -> Optional[str]:
    lower_text = normalize(text)

    for category, words in BUDGET_CATEGORY_HINTS.items():
        for word in words:
            if word in lower_text:
                return category

    return None


def is_short_followup(text: str) -> bool:
    stripped = normalize(text)

    if not stripped:
        return False

    word_count = len(stripped.split())

    # Only tiny follow-ups should reuse previous context
    # examples: "goa", "beach", "3 days", "under 15000"
    if word_count <= 2:
        return True

    for pattern in SHORT_FOLLOWUP_PATTERNS:
        if re.match(pattern, stripped):
            return True

    return False


def get_last_user_preferences(history: List[MessageItem]) -> Dict[str, Any]:
    extracted = {}

    for msg in reversed(history):
        if msg.sender != "user":
            continue

        text = msg.text

        if not extracted.get("destination"):
            extracted["destination"] = extract_destination(text)

        if not extracted.get("travel_type"):
            extracted["travel_type"] = extract_travel_type(text)

        if not extracted.get("duration_days"):
            extracted["duration_days"] = extract_duration(text)

        if not extracted.get("budget"):
            extracted["budget"] = extract_budget(text)

        if not extracted.get("best_for"):
            extracted["best_for"] = extract_best_for(text)

        if not extracted.get("season"):
            extracted["season"] = extract_season(text)

        if not extracted.get("budget_category"):
            extracted["budget_category"] = extract_budget_category(text)

    return extracted


def merge_preferences(current_text: str, history: List[MessageItem]) -> Dict[str, Any]:
    current = {
        "destination": extract_destination(current_text),
        "travel_type": extract_travel_type(current_text),
        "duration_days": extract_duration(current_text),
        "budget": extract_budget(current_text),
        "best_for": extract_best_for(current_text),
        "season": extract_season(current_text),
        "budget_category": extract_budget_category(current_text),
    }

    # For full sentences, use only current message extraction
    if not is_short_followup(current_text):
        return current

    previous = get_last_user_preferences(history)

    merged = {}
    for key in current.keys():
        merged[key] = current.get(key) if current.get(key) is not None else previous.get(key)

    return merged


def package_matches_destination(pkg: Dict[str, Any], destination: str) -> bool:
    d = normalize(destination)

    if d in normalize(pkg.get("destination", "")):
        return True

    if d in normalize(pkg.get("package_name", "")):
        return True

    for place in pkg.get("places_covered", []):
        if d in normalize(place.get("name", "")):
            return True
        if d in normalize(place.get("about", "")):
            return True

    return False


def score_package(pkg: Dict[str, Any], prefs: Dict[str, Any]) -> Dict[str, Any]:
    score = 35
    reasons = []

    destination = normalize(prefs.get("destination"))
    travel_type = normalize(prefs.get("travel_type"))
    budget = prefs.get("budget")
    duration_days = prefs.get("duration_days")
    best_for = normalize(prefs.get("best_for"))
    season = normalize(prefs.get("season"))
    budget_category = normalize(prefs.get("budget_category"))

    pkg_destination = normalize(pkg.get("destination"))
    pkg_name = normalize(pkg.get("package_name"))
    pkg_type = normalize(pkg.get("travel_type"))
    pkg_budget_category = normalize(pkg.get("budget_category"))
    pkg_tags = [normalize(x) for x in pkg.get("tags", [])]
    pkg_best_for = [normalize(x) for x in pkg.get("best_for", [])]
    pkg_places = [normalize(place.get("name", "")) for place in pkg.get("places_covered", [])]
    pkg_place_about = [normalize(place.get("about", "")) for place in pkg.get("places_covered", [])]
    pkg_duration = int(pkg.get("duration_days", 0))
    pkg_price = int(pkg.get("price_per_person", 10**9))
    pkg_rating = float(pkg.get("rating", 4.0))
    pkg_popularity = int(pkg.get("popularity", 75))
    pkg_season = normalize(pkg.get("season"))

    if destination:
        if destination in pkg_destination or destination in pkg_name or destination in pkg_places:
            score += 30
            reasons.append("destination match")
        elif any(destination in about for about in pkg_place_about):
            score += 16
            reasons.append("place relevance")

    if travel_type:
        if travel_type == pkg_type:
            score += 24
            reasons.append("travel style match")
        elif travel_type in pkg_tags:
            score += 12
            reasons.append("similar travel style")

    if duration_days:
        if pkg_duration == duration_days:
            score += 18
            reasons.append("duration match")
        elif abs(pkg_duration - int(duration_days)) == 1:
            score += 9
            reasons.append("close duration")
        elif abs(pkg_duration - int(duration_days)) == 2:
            score += 4
            reasons.append("near duration")

    if budget:
        if pkg_price <= budget:
            score += 20
            reasons.append("within budget")
        else:
            over = pkg_price - budget
            if over <= 2000:
                score += 6
                reasons.append("slightly above budget")
            elif over <= 5000:
                score -= 5
            else:
                score -= 15

    if best_for:
        if best_for in pkg_best_for:
            score += 16
            reasons.append(f"great for {best_for}")

    if season:
        if season == pkg_season:
            score += 12
            reasons.append(f"good for {season}")

    if budget_category:
        if budget_category == pkg_budget_category:
            score += 10
            reasons.append("budget category match")

    score += int((pkg_rating - 4.0) * 10)
    score += int((pkg_popularity - 70) / 5)

    final_score = max(35, min(99, score))

    if final_score >= 90:
        label = "Excellent Fit"
    elif final_score >= 80:
        label = "Strong Match"
    elif final_score >= 70:
        label = "Good Match"
    else:
        label = "Recommended"

    summary = ", ".join(reasons[:3]) if reasons else "general travel preference match"

    pkg_with_meta = dict(pkg)
    pkg_with_meta["match_score"] = final_score
    pkg_with_meta["match_label"] = label
    pkg_with_meta["match_reason"] = summary

    return pkg_with_meta


def get_missing_fields(prefs: Dict[str, Any]) -> List[str]:
    missing = []

    if not prefs.get("destination"):
        missing.append("destination")
    if not prefs.get("travel_type"):
        missing.append("travel_type")
    if not prefs.get("duration_days"):
        missing.append("duration_days")
    if not prefs.get("budget"):
        missing.append("budget")

    return missing


def build_reply(prefs: Dict[str, Any], results: List[Dict[str, Any]], missing_fields: List[str]) -> str:
    if results:
        parts = []

        if prefs.get("destination"):
            parts.append(f"destination: {prefs['destination']}")
        if prefs.get("travel_type"):
            parts.append(f"trip style: {prefs['travel_type']}")
        if prefs.get("duration_days"):
            parts.append(f"duration: {prefs['duration_days']} days")
        if prefs.get("budget"):
            parts.append(f"budget: ₹{prefs['budget']}")

        if parts:
            return "I found some strong India tour options based on your " + ", ".join(parts) + "."
        return "I found some India tour packages you might like."

    if missing_fields:
        labels = {
            "destination": "destination",
            "travel_type": "trip style",
            "duration_days": "duration",
            "budget": "budget",
        }
        missing_text = ", ".join(labels[x] for x in missing_fields[:2])
        return f"I can help with that. I just need your {missing_text} to recommend the best India tour packages."

    return "Tell me your destination, trip style, duration, or budget and I’ll suggest good India tour packages."


def build_suggested_questions(prefs: Dict[str, Any], missing_fields: List[str]) -> List[str]:
    if missing_fields:
        first = missing_fields[0]

        if first == "destination":
            return ["Goa beach trip", "Kashmir nature trip", "Jaipur heritage trip"]
        if first == "travel_type":
            return ["Adventure trip", "Beach trip", "Spiritual trip"]
        if first == "duration_days":
            return ["3 day trip", "5 day trip", "7 day trip"]
        if first == "budget":
            return ["Under 10000", "Under 15000", "Under 25000"]

    suggestions = []

    if prefs.get("destination"):
        suggestions.append(f"{prefs['destination']} trip under 20000")
    if prefs.get("travel_type"):
        suggestions.append(f"Best {prefs['travel_type']} trips in India")
    if prefs.get("season"):
        suggestions.append(f"Best places to visit in {prefs['season']} in India")

    suggestions.extend([
        "Trip with friends in India",
        "Family vacation in India",
        "Romantic India trip under 20000",
    ])

    seen = set()
    unique = []
    for s in suggestions:
        if s not in seen:
            seen.add(s)
            unique.append(s)

    return unique[:3]


@app.get("/")
def root():
    return {"message": "TripGenie India backend is running"}


@app.post("/chat")
def chat(req: ChatRequest):
    prefs = merge_preferences(req.message, req.history or [])

    missing_fields = get_missing_fields(prefs)
    needs_follow_up = len(missing_fields) > 0

    scored = [score_package(pkg, prefs) for pkg in PACKAGES]

    filtered = []
    for pkg in scored:
        keep = True

        if prefs.get("destination"):
            if not package_matches_destination(pkg, prefs["destination"]):
                if pkg["match_score"] < 70:
                    keep = False

        if prefs.get("travel_type"):
            t = normalize(prefs["travel_type"])
            pkg_type = normalize(pkg.get("travel_type"))
            pkg_tags = [normalize(x) for x in pkg.get("tags", [])]

            if t != pkg_type and t not in pkg_tags:
                if pkg["match_score"] < 68:
                    keep = False

        if prefs.get("budget"):
            pkg_price = int(pkg.get("price_per_person", 0))
            if pkg_price > prefs["budget"] + 5000 and pkg["match_score"] < 78:
                keep = False

        if keep:
            filtered.append(pkg)

    if not filtered:
        filtered = scored

    filtered.sort(
        key=lambda x: (
            x["match_score"],
            x.get("rating", 0),
            x.get("popularity", 0)
        ),
        reverse=True
    )

    recommended = filtered[:6]
    reply = build_reply(prefs, recommended, missing_fields)
    suggested_questions = build_suggested_questions(prefs, missing_fields)

    return {
        "reply": reply,
        "recommended_packages": recommended,
        "extracted_preferences": prefs,
        "needs_follow_up": needs_follow_up,
        "missing_fields": missing_fields,
        "suggested_questions": suggested_questions,
    }