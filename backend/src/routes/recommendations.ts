import { Router, type RequestHandler } from 'express';
import rateLimit from 'express-rate-limit';
import { recommend, recommendRequestSchema, type EngineItem, type OutfitDto, type RankedOutfit, type RecommendResponse, type WeatherSnapshot } from '@stylesage/shared';
import type { Config } from '../config.js';
import type { LlmProvider } from '../ai/provider.js';
import type { DailyQuota } from '../ai/quota.js';
import { explainTopOutfits, type StylistResult } from '../ai/stylist.js';
import { HttpError, handler, parseBody } from '../lib/http.js';
import { Item } from '../models/Item.js';
import { User } from '../models/User.js';
import { recentWear } from '../services/wearStats.js';
import { TtlCache, type WeatherService } from '../services/weather.js';

const EXPLAINED = 3;

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      aiLimited?: boolean;
    }
  }
}

function toDto(o: RankedOutfit): OutfitDto {
  return {
    id: o.id,
    itemIds: o.itemIds,
    slots: Object.fromEntries(Object.entries(o.slots).filter(([, v]) => v).map(([k, v]) => [k, v!.id])),
    score: o.score,
    breakdown: o.breakdown,
    warnings: o.warnings,
    variety: o.variety,
  };
}

export function recommendationsRouter(
  config: Config,
  auth: RequestHandler,
  weather: WeatherService,
  provider: LlmProvider | null,
  quota: DailyQuota,
): Router {
  const router = Router();
  const stylistCache = new TtlCache<StylistResult>(6 * 60 * 60_000, 500);
  // Over the per-IP AI limit we still answer, just with rule-based explanations.
  const aiLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: config.NODE_ENV === 'test' ? 1000 : config.AI_RATE_PER_HOUR,
    standardHeaders: false,
    legacyHeaders: false,
    handler: (req, _res, next) => {
      req.aiLimited = true;
      next();
    },
  });

  router.post(
    '/',
    auth,
    aiLimiter,
    handler(async (req, res) => {
      const input = parseBody(recommendRequestSchema, req.body);
      const user = await User.findById(req.userId);
      if (!user) throw new HttpError(401, 'Account no longer exists');

      let w: WeatherSnapshot | null = null;
      let weatherNote: string | undefined;
      let today = input.today;
      try {
        let place: { lat: number; lon: number; name?: string } | null = null;
        if (input.lat !== undefined && input.lon !== undefined) place = { lat: input.lat, lon: input.lon };
        else if (user.city) place = await weather.geocode(user.city);
        if (place) {
          const f = await weather.forecast(place.lat, place.lon, place.name);
          w = f.weather;
          today = f.localDate;
        } else {
          weatherNote = user.city ? `Couldn't find "${user.city}"; check the city in your profile.` : 'Share your location or set a city in your profile for weather-aware picks.';
        }
      } catch (err) {
        console.warn(`Weather unavailable: ${err instanceof Error ? err.message : err}`);
        weatherNote = 'Weather service is unavailable right now, so picks assume mild weather.';
      }

      const [docs, wearLog] = await Promise.all([Item.find({ userId: req.userId }).lean(), recentWear(req.userId!, today, user.freshnessDays)]);
      const items: EngineItem[] = docs.map((d) => ({
        id: String(d._id), name: d.name, category: d.category, subType: d.subType,
        colors: d.colors.map((c) => ({ hex: c.hex!, share: c.share! })), pattern: d.pattern, formality: d.formality,
        warmth: d.warmth, favorite: d.favorite,
      }));
      const ranked = recommend({ items, wearLog, weather: w, occasion: input.occasion, today, freshnessDays: user.freshnessDays, limit: 10 });

      let stylist: StylistResult = { order: [], explanations: {}, source: 'rules' };
      const top = ranked.slice(0, EXPLAINED);
      if (top.length && input.explain) {
        const key = `${req.userId}:${today}:${input.occasion}:${Math.round(w?.feelsLikeC ?? 99)}:${top.map((o) => o.id).join('|')}`;
        const cached = stylistCache.get(key);
        if (cached) stylist = cached;
        else {
          const ai = req.aiLimited ? null : provider;
          stylist = await explainTopOutfits(ai, quota, top, { occasion: input.occasion, weather: w });
          if (req.aiLimited && provider) stylist.note = 'You’ve asked the AI stylist a lot this hour, so these notes come from the scoring rules.';
          if (stylist.source === 'ai' || !provider) stylistCache.set(key, stylist);
        }
      }

      const byId = new Map(ranked.map((o) => [o.id, o]));
      const ordered = [...stylist.order.map((id) => byId.get(id)!), ...ranked.filter((o) => !stylist.order.includes(o.id))];
      const outfits = ordered.map((o) => ({ ...toDto(o), ...(stylist.explanations[o.id] ? { explanation: stylist.explanations[o.id]!.explanation, tip: stylist.explanations[o.id]!.tip } : {}) }));

      const counts = { tops: items.filter((i) => i.category === 'top').length, bottoms: items.filter((i) => i.category === 'bottom').length, dresses: items.filter((i) => i.category === 'dress').length };
      const body: RecommendResponse = {
        occasion: input.occasion,
        today,
        weather: w,
        weatherNote,
        outfits,
        stylist: { source: stylist.source, note: stylist.note },
        emptyReason: outfits.length
          ? undefined
          : !items.length
            ? 'Your wardrobe is empty.'
            : `Add at least one top and one bottom, or a dress (you have ${counts.tops} tops, ${counts.bottoms} bottoms, ${counts.dresses} dresses).`,
      };
      res.json(body);
    }),
  );

  return router;
}
