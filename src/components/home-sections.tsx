"use client";
import type { ReactNode } from "react";
import {
  ArrowUp,
  ArrowDown,
  ChevronDown,
  SlidersHorizontal,
} from "lucide-react";
import { useViewState } from "./view-memory";

type Item = {
  id: string;
  title: string;
  content: ReactNode;
  collapsed?: boolean;
};
export default function HomeSections({
  items,
  compact = false,
  featured,
  desktopSupplement,
  beforeCustomize,
}: {
  items: Item[];
  compact?: boolean;
  featured?: ReactNode;
  desktopSupplement?: ReactNode;
  beforeCustomize?: ReactNode;
}) {
  const [preferences, setPreferences] = useViewState<{
    order: string[];
    collapsed: Record<string, boolean>;
  }>("home-layout", { order: [], collapsed: {} }, true);
  const [customizing, setCustomizing] = useViewState("customize-home", false);
  const order = [
    ...new Set([...preferences.order, ...items.map((item) => item.id)]),
  ].filter((id) => items.some((item) => item.id === id));
  const collapsed = (item: Item) =>
    preferences.collapsed[item.id] ?? !!item.collapsed;
  const toggle = (item: Item) =>
    setPreferences((current) => ({
      ...current,
      collapsed: { ...current.collapsed, [item.id]: !collapsed(item) },
    }));
  const move = (id: string, direction: number) => {
    const next = [...order],
      index = next.indexOf(id),
      destination = index + direction;
    if (destination < 0 || destination >= next.length) return;
    [next[index], next[destination]] = [next[destination], next[index]];
    setPreferences((current) => ({ ...current, order: next }));
  };
  const orderedItems = order.map((id) => items.find((item) => item.id === id)!);
  const renderItem = (item: Item) => {
    const { id } = item;
    return (
      <div key={id} data-home-section={id}>
        {collapsed(item) ? (
          <button
            className="home-section-collapsed"
            aria-expanded={false}
            onClick={() => toggle(item)}
          >
            <span>{item.title}</span>
            <ChevronDown size={17} />
          </button>
        ) : (
          <>
            {item.content}
            {item.collapsed && (
              <button
                className="text-btn home-section-hide"
                onClick={() => toggle(item)}
                title={`Collapse ${item.title}`}
              >
                Show less
              </button>
            )}
          </>
        )}
      </div>
    );
  };
  const splitDefault = compact && Boolean(featured) && !preferences.order.length;
  const weeklyPanels = new Set(["calendar","insight"]);
  const sectionList = (
    <div className="home-section-list" data-default-order={Boolean(splitDefault)}>
      {splitDefault ? (
        <>
          <div className="home-section-column">
            {featured}
            {orderedItems.filter((item) => !weeklyPanels.has(item.id)).map(renderItem)}
          </div>
          <div className="home-section-column">
            {orderedItems.filter((item) => weeklyPanels.has(item.id)).map(renderItem)}
            {desktopSupplement}
          </div>
        </>
      ) : (
        <>
          {featured}
          {orderedItems.map(renderItem)}
        </>
      )}
    </div>
  );
  return (
    <section
      className={`home-secondary${compact ? " home-sections-compact" : ""}`}
      aria-label="Your Home sections"
    >
      {compact && sectionList}
      {beforeCustomize}
      <div className="home-layout-heading">
        <span>Your space</span>
        <button
          className="text-btn"
          aria-expanded={customizing}
          onClick={() => setCustomizing(!customizing)}
        >
          <SlidersHorizontal size={15} />
          {customizing ? "Done" : "Customize Home"}
        </button>
      </div>
      {customizing && (
        <div className="home-layout-editor">
          <p>
            Show or hide sections and choose their order. Saved on this device.
          </p>
          {order.map((id, index) => {
            const item = items.find((item) => item.id === id)!;
            return (
              <div key={id}>
                <label>
                  <input
                    type="checkbox"
                    checked={!collapsed(item)}
                    onChange={() => toggle(item)}
                  />
                  {item.title}
                </label>
                <button
                  className="icon-btn"
                  aria-label={`Move ${item.title} up`}
                  disabled={index === 0}
                  onClick={() => move(id, -1)}
                >
                  <ArrowUp size={16} />
                </button>
                <button
                  className="icon-btn"
                  aria-label={`Move ${item.title} down`}
                  disabled={index === order.length - 1}
                  onClick={() => move(id, 1)}
                >
                  <ArrowDown size={16} />
                </button>
              </div>
            );
          })}
          <button
            className="text-btn"
            onClick={() => setPreferences({ order: [], collapsed: {} })}
          >
            Reset layout
          </button>
        </div>
      )}
      {!compact && sectionList}
    </section>
  );
}
