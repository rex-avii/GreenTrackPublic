import uuid
from typing import Optional, Dict, Any
from pydantic import BaseModel, Field, EmailStr, ConfigDict

from ..core.security import now_iso


def new_id() -> str:
    return str(uuid.uuid4())


class BaseDocument(BaseModel):
    model_config = ConfigDict(extra="ignore")

    def to_mongo(self) -> dict:
        return self.model_dump()

    @classmethod
    def from_mongo(cls, doc: dict):
        return cls(**doc) if doc else None


class User(BaseDocument):
    user_id: str = Field(default_factory=new_id)
    email: str
    name: str = ""
    role: str = "user"
    status: str = "active"
    created_at: str = Field(default_factory=now_iso)
    last_login: Optional[str] = None


class Entry(BaseDocument):
    entry_id: str = Field(default_factory=new_id)
    user_id: str
    mode: str = "simple"
    inputs: Dict[str, Any]
    breakdown: Dict[str, float]
    total_kg: float
    created_at: str = Field(default_factory=now_iso)


class Tip(BaseDocument):
    tip_id: str = Field(default_factory=new_id)
    title: str
    description: str
    category: str = "General"
    co2_saving_kg: float = 0
    money_saving: float = 0
    effort: str = "medium"
    source: str = "admin"
    active: bool = True
    created_at: str = Field(default_factory=now_iso)


class Activity(BaseDocument):
    activity_id: str = Field(default_factory=new_id)
    user_id: str
    email: str
    action: str
    detail: str = ""
    created_at: str = Field(default_factory=now_iso)


# ---- request schemas ----
class OtpRequest(BaseModel):
    email: EmailStr
    name: Optional[str] = None


class OtpVerify(BaseModel):
    email: EmailStr
    code: str


class FootprintInput(BaseModel):
    mode: str = "simple"
    electricity_kwh: float = 0
    gas_m3: float = 0
    car_km: float = 0
    public_transport_km: float = 0
    flight_hours: float = 0
    diet: str = "average"
    waste_kg_week: float = 0
    recycles: bool = False
    water_liters_day: float = 0
    shopping_spend: float = 0
    household_size: int = 1
    region: str = "Global"
    currency: str = "USD"


class ActionToggle(BaseModel):
    title: str
    co2_saving_kg: float = 0
    money_saving: float = 0
    done: bool = True


class UserStatusUpdate(BaseModel):
    status: str
