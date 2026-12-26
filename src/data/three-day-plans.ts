// Ready 3-day plans, made from two routes on the site. Every night is at a place from our
// checked list (src/data/service-places.json) that the route article or its area names;
// distances are measured along the route line. The town names are those of the route stops.
export interface ThreeDayPlan {
  city: "valencia" | "alicante";
  days: { towns: string[]; night: string }[];
}

export const PLANS: Record<string, ThreeDayPlan> = {
  "costa-blanca": {
    city: "valencia",
    days: [
      { towns: ["Valencia", "Cullera", "Gandía"], night: "la-escalada-gandia" },
      { towns: ["Gandía", "Dénia", "Jávea"], night: "camping-el-naranjal-javea" },
      { towns: ["Jávea", "Calpe", "Altea"], night: "san-antonio-camper-park-altea" },
    ],
  },
  "provincia-alicante": {
    city: "alicante",
    days: [
      { towns: ["Alicante", "Villajoyosa"], night: "camping-el-torres-vila-joiosa" },
      { towns: ["Villajoyosa", "Guadalest", "Altea"], night: "san-antonio-camper-park-altea" },
      { towns: ["Altea", "Calpe", "Jávea"], night: "camping-el-naranjal-javea" },
    ],
  },
};
