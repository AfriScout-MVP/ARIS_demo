import { describe, expect, it } from "vitest";
import { addFederationSeat, api, login } from "../helpers";

describe("official gender (women and men referees)", async () => {
  const seat = await addFederationSeat("GNA");
  const fed = await login(seat.email);
  const person = (o: object = {}) => ({ kind: "referee", name: "Awa Diop", level: "National D1", city: "Gnaville", ...o });
  const create = (body: object) => api("POST", "/api/v1/officials", { session: fed, body });

  it("is recorded on creation, listed, and filterable", async () => {
    const woman = await create(person({ gender: "female" }));
    const man = await create(person({ name: "Omar Sy", gender: "male" }));
    const unknown = await create(person({ name: "Unknown Person" }));
    expect(woman.status).toBe(201);
    expect(woman.json.official.gender).toBe("female");
    expect(man.json.official.gender).toBe("male");
    expect(unknown.json.official.gender).toBeNull(); // never guessed

    const women = await api("GET", "/api/v1/officials?gender=female", { session: fed });
    const names = women.json.officials.map((o: { name: string }) => o.name);
    expect(names).toContain("Awa Diop");
    expect(names).not.toContain("Omar Sy");
    expect(names).not.toContain("Unknown Person");
  });

  it("can be edited, cleared, and refuses anything but male/female", async () => {
    const made = await create(person({ name: "Edit Me" }));
    const id = made.json.official.id;
    const set = await api("PATCH", `/api/v1/officials/${id}`, { session: fed, body: { gender: "female" } });
    expect(set.json.official.gender).toBe("female");
    const cleared = await api("PATCH", `/api/v1/officials/${id}`, { session: fed, body: { gender: null } });
    expect(cleared.json.official.gender).toBeNull();
    expect((await api("PATCH", `/api/v1/officials/${id}`, { session: fed, body: { gender: "other" } })).status).toBe(422);
    expect((await create(person({ gender: "x" }))).status).toBe(422);
  });
});
