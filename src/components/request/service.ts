export const Service = {
  WEBSCRAPER: "WEBSCRAPER",
  AUTH: "AUTH",
} as const;
export type Service = (typeof Service)[keyof typeof Service];

export const Method = {
  GET: "GET",
  POST: "POST",
  PUT: "PUT",
  PATCH: "PATCH",
  DELETE: "DELETE",
} as const;
export type Method = (typeof Method)[keyof typeof Method];

export const SERVICE_BASE_URL: Record<Service, string> = {
  [Service.WEBSCRAPER]: "https://api.webscraper.ropegeo.com",
  [Service.AUTH]: "https://api.auth.ropegeo.com",
};

export type RopeGeoAuthMode = "none" | "required";
