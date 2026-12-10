"""Pydantic request/response models."""
from pydantic import BaseModel, Field


class PlanOut(BaseModel):
    id: str
    name: str
    questions: int
    price: int


class ProfileOut(BaseModel):
    businessName: str
    descriptor: str
    competitors: list[str]
    plan: str
    isSample: bool = False


class CompetitorRateOut(BaseModel):
    name: str
    rate: int


class RunOut(BaseModel):
    id: int
    date: str
    score: int
    mentioned: int
    total: int
    trigger: str
    mode: str
    competitorRates: list[CompetitorRateOut]


class LatestResultOut(BaseModel):
    question: str
    answer: str
    mentioned: bool
    competitorsMentioned: list[str]
    error: str | None


class StateOut(BaseModel):
    profile: ProfileOut | None
    questions: list[str]
    plans: list[PlanOut]
    runs: list[RunOut]
    latestResults: list[LatestResultOut]
    assistantMode: str


class SaveProfileIn(BaseModel):
    businessName: str = Field(min_length=1, max_length=120)
    descriptor: str = Field(default="", max_length=200)
    competitors: list[str] = Field(default_factory=list, max_length=10)
    questions: list[str] = Field(min_length=1, max_length=50)


class SetPlanIn(BaseModel):
    plan: str


class SuggestIn(BaseModel):
    businessName: str = Field(min_length=1, max_length=120)
    descriptor: str = Field(default="", max_length=200)


class CheckOut(BaseModel):
    runId: int
    score: int
    mentioned: int
    total: int
    mode: str


class WeeklyOut(BaseModel):
    ran: bool
    reason: str
    score: int | None


class HealthOut(BaseModel):
    status: str
    assistantMode: str
    database: str
    weeklyJob: str | None
