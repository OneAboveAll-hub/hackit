import { useLang } from "./Language";
import React, { useState } from "react";

const crops = [
  "Rice",
  "Maize",
  "Cotton",
  "Chilli",
  "Groundnut",
  "Sugarcane",
  "Wheat",
  "Millet",
  "Sorghum",
  "Black gram",
  "Green gram",
  "Red gram",
  "Bengal gram",
  "Soybean",
  "Sunflower",
  "Turmeric",
  "Tomato",
  "Onion",
  "Potato",
  "Brinjal",
  "Okra",
  "Banana",
  "Mango",
  "Coconut",
  "Papaya",
];
const soils = [
  "Clay",
  "Clay loam",
  "Loam",
  "Sand",
  "Sandy loam",
  "Sandy clay",
  "Sandy clay loam",
  "Silt",
  "Silt loam",
  "Silty clay",
  "Silty clay loam",
  "Black soil",
  "Red soil",
  "Alluvial soil",
  "Laterite soil",
  "Not sure",
];
export const WATER_SOURCES = [
  "Canal",
  "Borewell",
  "Rain-fed",
  "Drip irrigation",
  "Sprinkler",
  "River / Pond",
  "Not sure",
];
const other = "__custom";
const locations = [
  "Guntur, Andhra Pradesh",
  "Vijayawada, Andhra Pradesh",
  "Tenali, Andhra Pradesh",
  "Bapatla, Andhra Pradesh",
  "Narasaraopet, Andhra Pradesh",
  "Ongole, Andhra Pradesh",
  "Visakhapatnam, Andhra Pradesh",
  "Vizianagaram, Andhra Pradesh",
  "Kakinada, Andhra Pradesh",
  "Nellore, Andhra Pradesh",
  "Kurnool, Andhra Pradesh",
  "Anantapur, Andhra Pradesh",
  "Tirupati, Andhra Pradesh",
];

function Choice({ name, label, options, value = "" }) {
  const { t: tr } = useLang();
  const [choice, setChoice] = useState(
    value && !options.includes(value) ? other : value,
  );
  const [custom, setCustom] = useState(options.includes(value) ? "" : value);
  return (
    <div className="entry-choice">
      <label>
        {tr(label)}
        <select
          name={choice === other ? undefined : name}
          required
          value={choice}
          onChange={(e) => setChoice(e.target.value)}
        >
          <option disabled value="">
            {tr("Select " + label.toLowerCase())}
          </option>
          {options.map((item) => (
            <option value={item} key={item}>
              {tr(item === "Rice" ? "Rice (Paddy)" : item)}
            </option>
          ))}
          <option value={other}>{tr("Other (enter manually)")}</option>
        </select>
      </label>
      {choice === other && (
        <label>
          {tr("Custom " + label.toLowerCase())}
          <input
            name={name}
            required
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            maxLength={60}
            pattern=".*\S.*"
            placeholder={tr("Enter " + label.toLowerCase())}
          />
        </label>
      )}
    </div>
  );
}

export default function FarmFields({ farm = {}, today, farms }) {
  const { t: tr } = useLang();
  const places = [...new Set([...farms.map((f) => f.location), ...locations])];
  return (
    <div className="entry-grid">
      <label>
        {tr("Farm name")}
        <input
          name="name"
          required
          maxLength={60}
          pattern=".*\S.*"
          defaultValue={farm.name}
          placeholder={tr("e.g. East Field")}
        />
      </label>
      <label>
        {tr("Location")}
        <input
          name="location"
          list="farm-places"
          autoComplete="off"
          required
          maxLength={120}
          pattern=".*\S.*"
          defaultValue={farm.location}
          placeholder={tr("Village or town")}
        />
      </label>
      <datalist id="farm-places">
        {places.map((x) => (
          <option key={x} value={x} />
        ))}
      </datalist>
      <Choice name="crop" label="Crop" options={crops} value={farm.crop} />
      <Choice name="soil" label="Soil type" options={soils} value={farm.soil} />
      <label>
        {tr("Area (acres)")}
        <input
          required
          name="area"
          type="number"
          inputMode="decimal"
          min="0.01"
          step="any"
          defaultValue={farm.area}
          placeholder={tr("e.g. 4.5")}
        />
      </label>
      <label>
        {tr("Sowing date")}
        <input
          required
          name="sown"
          type="date"
          max={today}
          defaultValue={farm.sown}
        />
      </label>
      <label>
        {tr("Water source")}
        <select name="water_source" defaultValue={farm.water_source || ""}>
          <option value="">{tr("Select water source (optional)")}</option>
          {WATER_SOURCES.map((source) => (
            <option key={source} value={source}>
              {tr(source)}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

export function ActivityFields({ observation, farm, today }) {
  const { t: tr } = useLang();
  return (
    <>
      <p className="entry-farm">
        {farm.name} · {tr(farm.crop)}
      </p>
      <div className="entry-grid">
        <label>
          {tr("Type")}
          <select
            name="type"
            defaultValue={observation ? "Observation" : "Task"}
          >
            <option value="Task">{tr("Task")}</option>
            <option value="Observation">{tr("Observation")}</option>
          </select>
        </label>
        <label>
          {tr("Category")}
          <select name="category" defaultValue="General">
            {[
              "General",
              "Irrigation",
              "Sowing",
              "Crop inspection",
              "Pests and disease",
              "Fertilizer",
              "Weeding",
              "Harvest",
              "Weather",
              "Other",
            ].map((c) => (
              <option value={c} key={c}>
                {tr(c)}
              </option>
            ))}
          </select>
        </label>
        <label className="entry-wide">
          {tr("Description")}
          <input
            name="text"
            required
            pattern=".*\S.*"
            maxLength={240}
            placeholder={tr("What did you notice or plan to do?")}
          />
        </label>
        <label>
          {tr("Date")}
          <input type="date" required name="day" defaultValue={today} />
        </label>
        <label>
          {tr("Time")}
          <input
            type="time"
            required
            name="time"
            defaultValue={new Date().toTimeString().slice(0, 5)}
          />
        </label>
      </div>
    </>
  );
}
