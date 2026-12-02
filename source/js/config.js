export const flowers = {
  rose: {
    name: "Rose", plural: "roses", color: "#a13b59", edge: "#651e38",
    icon: [" .---. ", "(((@)))", " '.)'  ", "  \\|/  ", "   |   "],
  },
  tulip: {
    name: "Tulip", plural: "tulips", color: "#b65b46", edge: "#813127",
    icon: ["\\_/\\_/","( 01 )"," \\__/ ","  |/  ","  |   "],
  },
  daisy: {
    name: "Daisy", plural: "daisies", color: "#a47a28", edge: "#694713",
    icon: ["  * *  "," *\\|/* ","*-(0)-*"," */|\\* ","   |   "],
  },
  lavender: {
    name: "Lavender", plural: "lavender stems", color: "#80659a", edge: "#49335f",
    icon: ["  *  ", " (0) ", "0\\|/0", " *|* ", "  |  "],
  },
  sunflower: {
    name: "Sunflower", plural: "sunflowers", color: "#b37519", edge: "#5f351c",
    icon: [" \\ | / ", "-(0@0)-", "-(@0@)-", " / | \\ ", "   |   "],
  },
  calla: {
    name: "Calla lily", plural: "calla lilies", color: "#a38e98", edge: "#694963",
    icon: ["     /~", "  .~// ", " ( 1/  ", "  \\_/  ", "   |   "],
  },
  orchid: {
    name: "Orchid", plural: "orchids", color: "#af6293", edge: "#772852",
    icon: ["   ()   ", ".~(  )~.", "(  )0( )", " '~{*}~'", "    |   "],
  },
  breath: {
    name: "Baby’s breath", plural: "baby’s breath stems", color: "#9b8765", edge: "#705439",
    icon: [" .*.  * ", "   \\/*.*", "*.* | / ", "  \\ |/  ", "   \\|   "],
  },
};

export const materials = {
  paper: {
    label: "wrapping paper",
    colors: [["Rosewater", "#c78388"], ["Kraft", "#b38b61"], ["Sage", "#829b78"], ["Wisteria", "#a993ba"], ["Oat", "#c3b691"]],
  },
  ribbon: {
    label: "ribbon",
    colors: [["Burgundy", "#803d54"], ["Forest", "#345d49"], ["Copper", "#ab5835"], ["Plum", "#674d81"], ["Slate", "#476078"]],
  },
};

export const viewWidth = 684;
export const viewHeight = 519;
export const sharpScale = 3;
export const motionScale = 1;
export const paperBackground = "#f7f3e9";
export const foliage = { stem: "#6d7d64", leaf: "#7d8a70", soft: "#939d84" };
export const defaultView = { yaw: .47, pitch: .19, zoom: .90, offsetX: 0, offsetY: 0 };
export const bloomOffsetLimit = [1.8, 1.15, 1.8];
export const defaultWeights = { paper: 3, ribbon: 2, stems: 2, flowers: 2 };
