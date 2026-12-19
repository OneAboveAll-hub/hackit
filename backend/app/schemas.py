from datetime import date
from typing import Literal
from pydantic import BaseModel, Field, field_validator


class FarmIn(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    location: str = Field(min_length=1, max_length=120)
    crop: str = Field(min_length=1, max_length=60)
    soil: str = Field(min_length=1, max_length=60)
    area: float = Field(gt=0, le=1000000)
    sown: date
    water_source: str | None = Field(default=None, max_length=60)

    @field_validator("name", "location", "crop", "soil")
    @classmethod
    def not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Required")
        return value.strip()

    @field_validator("water_source")
    @classmethod
    def clean_water_source(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class ActivityIn(BaseModel):
    type: Literal["Task", "Observation"] = "Task"
    category: str = Field(default="General", max_length=60)
    text: str = Field(min_length=1, max_length=240)
    day: date
    time: str = Field(default="09:00", pattern=r"^(?:[01]\d|2[0-3]):[0-5]\d$")
    done: bool | None = None

    @field_validator("text")
    @classmethod
    def text_not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Required")
        return value.strip()


class ActivityUpdate(BaseModel):
    done: bool


class CropCareIn(BaseModel):
    crop_type: str = Field(min_length=1, max_length=60)
    location: str = Field(min_length=1, max_length=120)
    soil_type: str = Field(min_length=1, max_length=60)
    water_source: str = Field(min_length=1, max_length=60)
    farm_id: str | None = None


class ChatIn(BaseModel):
    message: str = Field(min_length=1, max_length=1000)
    language: str = "en"
    farm: dict = Field(default_factory=dict)
    history: list[dict] = Field(default_factory=list)


class SignupIn(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=8, max_length=128)
    full_name: str = Field(default="", max_length=80)

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str) -> str:
        cleaned = value.strip().lower()
        if "@" not in cleaned or "." not in cleaned.split("@")[-1]:
            raise ValueError("Enter a valid email address")
        return cleaned

    @field_validator("full_name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        return value.strip()


class LoginIn(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        return value.strip().lower()
