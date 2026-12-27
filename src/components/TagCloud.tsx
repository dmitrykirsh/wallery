import { useMemo, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useLang } from "../lib/LangContext";
import { shuffledTags } from "../lib/tags";

export default function TagCloud({ onSelect, includeNsfw }: { onSelect: (tag: string) => void; includeNsfw?: boolean }) {
  const { t } = useLang();
  const tags = useMemo(() => shuffledTags(includeNsfw).slice(0, 60), [includeNsfw]);
  const [expanded, setExpanded] = useState(false);
  return (
    <section className="topics">
      <div className="row-head">
        <h2>{t("home.tags")}</h2>
        <button type="button" className="row-more" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}{t(expanded ? "home.less" : "home.more")}
        </button>
      </div>
      <div className={expanded ? "tags expanded" : "tags no-scrollbar"}>
        {tags.map((tag) => (
          <button type="button" key={tag} onClick={() => onSelect(tag)}><span>#</span>{tag}</button>
        ))}
      </div>
    </section>
  );
}
