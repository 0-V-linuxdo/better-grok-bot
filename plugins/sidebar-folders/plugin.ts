import { definePlugin } from "@better-grok-bot/sdk";

const ENTRY_CHUNK = /^assets\/index\.eager-app-[\w-]+\.js$/;
/** 1.3.0: sections store + English labels live in eager-app; 1.4.0 moved them to eager-platform. Not chunk-agents-* (those also copy the label catalog). */
const APP_CHUNK = /^assets\/index\.eager-(?:app|platform)-[\w-]+\.js$/;

/**
 * Folders in the sidebar, built on the app's own sidebar sections (create, rename, delete, drag bots in and out).
 *
 * The app only shows sections when the connected computer answers `getHostSidebarSections` with a list; when it
 * answers null or rejects (Grok Bot has no Cursor computer) the native store used to stay unsupported. `sections-storage`
 * routes reads and writes through the runtime: host list wins, else a local copy, else `[]`, so folders always work.
 * New folder is a Folders bar `+` above the bot list (not a header icon next to Search). Creating a folder focuses
 * rename. Other patches: folder ordering, drop-at-pointer, wording, bot-menu without the multiplayer flag, and the
 * header bot count that `styles.css` shows.
 */
export default definePlugin({
	id: "sidebar-folders",
	name: "Sidebar Folders",
	description: "Folders in the sidebar. New folder is a + on the Folders bar; create, rename, delete, drag bots in and out.",
	version: "0.2.11",
	apiVersion: 1,
	runtime: "runtime.ts",
	styles: "styles.css",
	patches: [
		{
			// The sections store's computer adapter. The runtime answers from its own copy when the computer has none.
			id: "sections-storage",
			file: APP_CHUNK,
			find: /box:\{get:(\i)=>(\i)\.getHostSidebarSections\(\{accountSlot:\1\}\),set:\((\i),(\i),(\i)\)=>\2\.setHostSidebarSections\(\{sections:\3,base:\5,accountSlot:\4\}\)\}/,
			replace:
				'box:{get:$1=>(p=>globalThis.BetterGrokBot?.call("sidebar-folders","readSections",p)??p)($2.getHostSidebarSections({accountSlot:$1})),set:($3,$4,$5)=>(p=>globalThis.BetterGrokBot?.call("sidebar-folders","writeSections",p,$3)??p)($2.setHostSidebarSections({sections:$3,base:$5,accountSlot:$4}))}',
		},
		{
			id: "default-name",
			file: APP_CHUNK,
			find: /(\i=`__agents__`,\i=`Unassigned`,\i=)`New section`/,
			replace: '$1"New folder"',
		},
		{
			// English menu labels: "folder" instead of "section".
			id: "labels",
			file: APP_CHUNK,
			find: /"Dunqdd":\[\["batchCount","plural",\{"0":\["Move to new section"\],"one":\["Move to new section"\],"other":\["Move ","#"," Bots to new section"\]\}\]\]/,
			replace: '"Dunqdd":[["batchCount","plural",{"0":["New folder"],"one":["New folder"],"other":["New folder with ","#"," Bots"]}]]',
		},
		{
			id: "label-create",
			file: APP_CHUNK,
			find: /"XCRrpy":\["Create section"\]/,
			replace: '"XCRrpy":["New folder"]',
		},
		{
			id: "label-move",
			file: APP_CHUNK,
			find: /"GYkPNu":\["Move to section"\]/,
			replace: '"GYkPNu":["Move to folder"]',
		},
		{
			id: "label-actions",
			file: APP_CHUNK,
			find: /"8gtQoG":\["Section actions"\]/,
			replace: '"8gtQoG":["Folder actions"]',
		},
		{
			id: "label-empty",
			file: APP_CHUNK,
			find: /"\+\/x6DF":\["Drag Bots here"\]/,
			replace: '"+/x6DF":["Drag bots here, or right\u2011click a bot"]',
		},
		{
			// Bot context menu "New folder" was gated on grok_bot_multiplayer (teams). Personal Grok Bot has no such flag.
			id: "menu-without-multiplayer",
			file: APP_CHUNK,
			find: /let (\i)=(\i),(\i)=\1&&!(\i)&&(\i),(\i);t\[6\]!==(\i)/,
			replace: "let $1=$2,$3=!$4&&$5,$6;t[6]!==$7",
		},
		{
			// Resolving sections into sidebar rows: a section's bots, filtered from the roster in roster order.
			// The runtime reorders them by the section's saved `agentIds`.
			id: "section-agent-order",
			file: APP_CHUNK,
			find: /(isCollapsed:(\i)\.isCollapsed,agents:)(\i\.filter\((\i)=>\2\.id===`__agents__`\?!\i\.has\(\4\.id\):\i\.get\(\4\.id\)===\2\.id\))/,
			replace: '$1(a=>globalThis.BetterGrokBot?.call("sidebar-folders","orderSectionAgents",$2,a)??a)($3)',
		},
		{
			// Sidebar drag-over: tells the runtime what is dragged over which drop target (for the insertion line).
			id: "drag-over",
			file: ENTRY_CHUNK,
			find: /(\i)\((\i)\?\.kind===`section`\?\2\.id:null\);let (\i)=(\i)\?\.kind===`pinned-tile`;/,
			replace: 'globalThis.BetterGrokBot?.call("sidebar-folders","dragOver",$4,$2);$&',
		},
		{
			// Sidebar drop of a bot (or a multi-selection) on a folder body or folder header.
			id: "drop-in-section",
			file: ENTRY_CHUNK,
			find: /if\((\i)\.kind===`agent`&&(\i)\.kind===`section-body`\)\{(\i)\(\1\.id,\2\.id\);return}/,
			replace:
				'if($1.kind==="agent"&&($2.kind==="section-body"||$2.kind==="section")){globalThis.BetterGrokBot?.call("sidebar-folders","dropAgent",$1.id,$2.id)??$3($1.id,$2.id);return}',
		},
		{
			// Native droppables for an agent row: folder body only. Add the folder header so a multi-drag can land on the folder itself.
			id: "drop-on-folder-header",
			file: ENTRY_CHUNK,
			find: /case`agent`:return\[`section-body`,`pin-grid`\]/,
			replace: "case`agent`:return[`section-body`,`section`,`pin-grid`]",
		},
		{
			// A section header's bot count as `data-bgb-bot-count` on the header button (the app renders its own
			// count only while the section is collapsed); styles.css shows it after every folder name.
			id: "header-count",
			file: ENTRY_CHUNK,
			find: /count:(\i)\.agents\.length,"data-section-id":\1\.id,/,
			replace: 'count:$1.agents.length,"data-bgb-bot-count":$1.agents.length,"data-section-id":$1.id,',
			expect: 1,
		},
	],
});
