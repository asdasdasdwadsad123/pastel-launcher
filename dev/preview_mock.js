// 브라우저 미리보기 전용 가짜 백엔드 (앱에는 포함되지 않음)
(() => {
  const now = Date.now() / 1000;
  const insts = [
    { id: "pvp-fabric-a1", name: "PvP Fabric", mc: "1.21.11", loader: "fabric", loader_version: "0.19.5", icon: 2, last_played: now - 3600, ready: true },
    { id: "vanilla-b2", name: "Vanilla 1.21", mc: "1.21.1", loader: "vanilla", loader_version: null, icon: 0, last_played: now - 86400 * 3 },
    { id: "forge-c3", name: "Forge Tech", mc: "1.20.1", loader: "forge", loader_version: "47.3.0", icon: 3, last_played: null },
    { id: "neo-d4", name: "NeoForge Test", mc: "1.21.1", loader: "neoforge", loader_version: "21.1.77", icon: 5, last_played: null },
    { id: "quilt-e5", name: "Quilt Pack", mc: "1.20.4", loader: "quilt", loader_version: "0.26.0", icon: 4, last_played: null },
  ];
  const types = ["release","release","release","snapshot","release","old","release","snapshot","release","release","release","release"];
  const ids = ["1.21.11","1.21.10","1.21.9","25w41a","1.21.8","b1.7.3","1.21.7","25w36b","1.21.4","1.21.1","1.20.4","1.20.1"];
  const versions = ids.map((id, i) => ({ id, type: types[i] }));
  let mods = [
    { file: "aurora-loader.jar", enabled: true, size: 8881859 },
    { file: "fabric-api-0.141.6+1.21.11.jar", enabled: true, size: 2420000 },
    { file: "sodium-fabric-0.7.3.jar", enabled: true, size: 1310000 },
    { file: "lithium-fabric-0.15.0.jar.disabled", enabled: false, size: 702000 },
  ];
  const ok = (data) => Promise.resolve({ ok: true, data });
  const api = {
    get_state: () => Promise.resolve({ account: { username: "1Hoya", offline: false }, settings: { ram_gb: 4, client_id: "", offline_name: "Player" } }),
    list_instances: () => ok(insts), mc_versions: () => ok(versions),
    loader_support: (mc) => ok({ fabric: true, forge: mc !== "1.21.11", neoforge: false, quilt: true }),
    loader_versions: (l) => ok(l === "fabric" ? ["0.19.5","0.19.4","0.19.2","0.18.4"] : ["1.0.0"]),
    create_instance: (d) => ok({ id: "x", ...d }), list_mods: () => ok(mods), pick_jars: () => Promise.resolve(["C:\\Users\\me\\Downloads\\aurora_2.jar", "C:\\mods\\iris-1.9.jar"]),
    modrinth_search: () => ok([
      { id: "AANobbMI", title: "Sodium", desc: "The fastest and most compatible rendering optimization mod for Minecraft", icon: null, downloads: 98234112, author: "jellysquid3" },
      { id: "YL57xq9U", title: "Iris Shaders", desc: "A modern shaders mod compatible with existing OptiFine shader packs", icon: null, downloads: 41000231, author: "coderbot" },
      { id: "gvQqBUqZ", title: "Lithium", desc: "A Fabric mod designed to optimize many areas of the game", icon: null, downloads: 56000000, author: "jellysquid3" },
    ]),
    modrinth_install: () => ok(["sodium-fabric-0.7.3.jar"]), toggle_mod: () => ok(null), remove_mod: () => ok(null), add_mods: () => ok(2),
    update_instance: () => ok({}), delete_instance: () => ok(null), duplicate_instance: () => ok(insts[0]), open_instance_dir: () => ok(null),
    launch: () => Promise.resolve({ ok: true }), save_settings: () => Promise.resolve(true), quit: () => {}, minimize: () => {},
  };
  window.pywebview = { api };
  window.addEventListener("DOMContentLoaded", () => setTimeout(() => window.dispatchEvent(new Event("pywebviewready")), 30));
})();
