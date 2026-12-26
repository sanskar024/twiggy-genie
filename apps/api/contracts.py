from pydantic import BaseModel


class Restaurant(BaseModel):
    id: str
    name: str
    city: str
    cuisine: str
    rating: float


class Dish(BaseModel):
    id: str
    restaurant_id: str
    restaurant: str
    name: str
    price: int
    eta: int
    prep_minutes: int
    veg_type: str
    spice_level: int
    jain_friendly: bool
    allergens: list[str]
    rating: float


class Line(Dish):
    quantity: int


class Menu(BaseModel):
    results: list[Dish]


class Discovery(Menu):
    reorder_id: str | None = None
    reorder_ids: list[str] = []
    restaurants: list[Restaurant]


class Quote(BaseModel):
    confirmation_id: str
    address: str
    version: int
    total: int
    eta: int
    expires: float
    second: bool


class Order(BaseModel):
    id: str
    status: str
    total: int


class Cart(BaseModel):
    items: list[Line]
    version: int
    total: int
    order: Order | None
    preview: Quote | None
