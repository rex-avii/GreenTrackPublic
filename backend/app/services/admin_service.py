from typing import Dict, List

from ..core.database import db


async def platform_stats() -> dict:
    users = await db.users.find({}, {"_id": 0}).to_list(2000)
    ents = await db.entries.find({}, {"_id": 0}).to_list(5000)
    actions = await db.actions.find({"done": True}, {"_id": 0}).to_list(5000)

    totals: Dict[str, float] = {"home": 0.0, "travel": 0.0, "food": 0.0, "waste": 0.0, "water": 0.0, "goods": 0.0}
    for e in ents:
        for k in totals:
            totals[k] += e["breakdown"].get(k, 0)
    n = max(len(ents), 1)

    by_month: Dict[str, dict] = {}
    for e in ents:
        d = by_month.setdefault(e["created_at"][:7], {"month": e["created_at"][:7], "total": 0.0, "count": 0})
        d["total"] += e["total_kg"]
        d["count"] += 1
    trend = [
        {"month": v["month"], "avg": round(v["total"] / v["count"], 1), "entries": v["count"]}
        for v in sorted(by_month.values(), key=lambda x: x["month"])
    ]

    signups: Dict[str, int] = {}
    for u in users:
        m = u.get("created_at", "")[:7]
        signups[m] = signups.get(m, 0) + 1

    return {
        "total_users": len(users),
        "active_users": len([u for u in users if u.get("status") == "active"]),
        "total_entries": len(ents),
        "avg_footprint": round(sum(e["total_kg"] for e in ents) / n, 1) if ents else 0,
        "co2_saved": round(sum(a.get("co2_saving_kg", 0) for a in actions), 1),
        "money_saved": round(sum(a.get("money_saving", 0) for a in actions), 2),
        "actions_completed": len(actions),
        "category_totals": [{"name": k.title(), "value": round(v / n, 1)} for k, v in totals.items()],
        "trend": trend,
        "signups": [{"month": m, "users": c} for m, c in sorted(signups.items()) if m],
    }


async def users_overview(q: str = "", status: str = "all") -> List[dict]:
    query: dict = {}
    if status in ("active", "suspended"):
        query["status"] = status
    if q:
        query["$or"] = [{"email": {"$regex": q, "$options": "i"}}, {"name": {"$regex": q, "$options": "i"}}]

    users = await db.users.find(query, {"_id": 0}).sort("created_at", -1).to_list(2000)
    ids = [u["user_id"] for u in users]

    entry_rows = await db.entries.aggregate([
        {"$match": {"user_id": {"$in": ids}}},
        {"$sort": {"created_at": -1}},
        {"$group": {"_id": "$user_id", "count": {"$sum": 1}, "latest": {"$first": "$total_kg"},
                    "last_at": {"$first": "$created_at"}}},
    ]).to_list(5000)
    emap = {r["_id"]: r for r in entry_rows}

    action_rows = await db.actions.aggregate([
        {"$match": {"user_id": {"$in": ids}, "done": True}},
        {"$group": {"_id": "$user_id", "actions": {"$sum": 1}, "money": {"$sum": "$money_saving"},
                    "co2": {"$sum": "$co2_saving_kg"}}},
    ]).to_list(5000)
    amap = {r["_id"]: r for r in action_rows}

    out = []
    for u in users:
        e = emap.get(u["user_id"], {})
        a = amap.get(u["user_id"], {})
        out.append({
            **u,
            "entries_count": e.get("count", 0),
            "latest_footprint": e.get("latest"),
            "last_entry_at": e.get("last_at"),
            "actions_done": a.get("actions", 0),
            "money_saved": round(a.get("money", 0), 2),
            "co2_saved": round(a.get("co2", 0), 1),
        })
    return out


async def user_detail(user_id: str) -> dict | None:
    user = await db.users.find_one({"user_id": user_id}, {"_id": 0})
    if not user:
        return None
    entries = await db.entries.find({"user_id": user_id}, {"_id": 0}).sort("created_at", -1).to_list(500)
    actions = await db.actions.find({"user_id": user_id}, {"_id": 0}).to_list(500)
    rec = await db.recommendations.find_one({"user_id": user_id}, {"_id": 0})
    activities = await db.activities.find({"user_id": user_id}, {"_id": 0}).sort("created_at", -1).to_list(200)
    done = [a for a in actions if a.get("done")]
    return {
        "user": user,
        "entries": entries,
        "actions": actions,
        "recommendations": rec["tips"] if rec else [],
        "ai_powered": rec.get("ai_powered", False) if rec else False,
        "activities": activities,
        "stats": {
            "entries_count": len(entries),
            "latest_footprint": entries[0]["total_kg"] if entries else None,
            "first_footprint": entries[-1]["total_kg"] if entries else None,
            "money_saved": round(sum(a.get("money_saving", 0) for a in done), 2),
            "co2_saved": round(sum(a.get("co2_saving_kg", 0) for a in done), 1),
            "actions_done": len(done),
        },
        "history": [{"date": e["created_at"][:10], "total": e["total_kg"], **e["breakdown"]} for e in reversed(entries)],
    }
