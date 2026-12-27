export const base = import.meta.env.BASE_URL;
export const go = (path: string) => {
  location.hash = "/" + path;
};
export function openList(ids: string[]) {
  sessionStorage.removeItem("scroll");
  sessionStorage.removeItem("chosen");
  sessionStorage.removeItem("notebook-view");
  sessionStorage.setItem("subset", JSON.stringify(ids));
  go("notebook");
}
