import { createContext, useContext } from "react";
import { load } from "../data/db";

export type Data = Awaited<ReturnType<typeof load>>;
export const Context = createContext<Data>(null!);
export const useData = () => useContext(Context);
