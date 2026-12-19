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
    def not_blank(cls, value):
        if not value.strip():
            raise ValueError("Required")
        return value.strip()

class ActivityIn(BaseModel):
    type: Literal["Task", "Observation"] = "Task"
    category: str = Field(default="General", max_length=60)
    text: str = Field(min_length=1, max_length=240)
    day: date
    time: str = Field(default="09:00", pattern=r"^(?:[01]\d|2[0-3]):[0-5]\d$")
    done: bool | None = None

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

class Credentials(BaseModel):
    email: str
    password: str = Field(min_length=8)
