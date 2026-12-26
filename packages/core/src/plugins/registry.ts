import type { ComponentPlugin, FormaPluginBundle, SyncPlugin, ToolPlugin } from './types.js';
import type { ModelProviderPlugin } from '../providers/types.js';

export class PluginRegistry {
  private syncPlugins = new Map<string, SyncPlugin<any>>();
  private componentPlugins = new Map<string, ComponentPlugin>();
  private providerPlugins = new Map<string, ModelProviderPlugin>();
  private toolPlugins = new Map<string, ToolPlugin>();

  registerSync(plugin: SyncPlugin<any>): this {
    this.syncPlugins.set(plugin.id, plugin);
    return this;
  }

  registerComponent(plugin: ComponentPlugin): this {
    this.componentPlugins.set(plugin.widgetType, plugin);
    return this;
  }

  registerProvider(plugin: ModelProviderPlugin): this {
    this.providerPlugins.set(plugin.id, plugin);
    return this;
  }

  registerTool(plugin: ToolPlugin): this {
    this.toolPlugins.set(plugin.id, plugin);
    return this;
  }

  registerBundle(bundle: FormaPluginBundle): this {
    bundle.sync?.forEach((p) => this.registerSync(p));
    bundle.components?.forEach((p) => this.registerComponent(p));
    bundle.providers?.forEach((p) => this.registerProvider(p));
    bundle.tools?.forEach((p) => this.registerTool(p));
    return this;
  }

  getSyncPlugin(id: string): SyncPlugin<any> | undefined {
    return this.syncPlugins.get(id);
  }

  listSyncPlugins(): SyncPlugin<any>[] {
    return Array.from(this.syncPlugins.values());
  }

  getComponentPlugin(widgetType: string): ComponentPlugin | undefined {
    return this.componentPlugins.get(widgetType);
  }

  listComponentPlugins(): ComponentPlugin[] {
    return Array.from(this.componentPlugins.values());
  }

  getProviderPlugin(id: string): ModelProviderPlugin | undefined {
    return this.providerPlugins.get(id);
  }

  listProviderPlugins(): ModelProviderPlugin[] {
    return Array.from(this.providerPlugins.values());
  }

  listToolPlugins(): ToolPlugin[] {
    return Array.from(this.toolPlugins.values());
  }
}
