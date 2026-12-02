import React from 'react';
import {
  CONNECTORS_CATALOG,
  filterConnectors,
  resolveConnectorsCopy
} from '../shared/connectorsCatalog.js';
import ConnectorBrandLogo from './ConnectorBrandLogo.jsx';

export default function ConnectorsSettingsView({
  langCode = 'ar',
  isRtl = true,
  connectedIds = [],
  query = '',
  onQueryChange,
  onToggleConnector,
  onBack,
  onClose
}) {
  const copy = resolveConnectorsCopy(langCode);
  const connectedSet = new Set(connectedIds);
  const installedConnectors = CONNECTORS_CATALOG.filter((item) => connectedSet.has(item.id));
  const filteredConnectors = filterConnectors(query, CONNECTORS_CATALOG);
  const chevron = isRtl ? '‹' : '›';
  const visibleInstalled = installedConnectors.slice(0, 5);
  const extraInstalledCount = Math.max(0, installedConnectors.length - visibleInstalled.length);

  return (
    <div className="connectors-subview" data-testid="connectors-screen">
      <div className="settings-header connectors-subbar">
        <button
          type="button"
          className="connectors-icon-btn"
          data-testid="connectors-back-button"
          onClick={onBack}
          aria-label={copy.backAria}
        >
          {isRtl ? '→' : '←'}
        </button>
        <h2>{copy.screenTitle}</h2>
        <button
          type="button"
          className="connectors-icon-btn"
          onClick={onClose}
          aria-label="Close settings"
        >
          ×
        </button>
      </div>

      <div className="settings-body connectors-body">
        <div className="connectors-section-label">
          <span>{copy.installedLabel}</span>
          <span>{chevron}</span>
        </div>

        <div className="connectors-installed-scroll" data-testid="connectors-installed-bar">
          {installedConnectors.length > 0 ? (
            <>
              {visibleInstalled.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="connectors-installed-box"
                  title={item.name}
                  aria-label={copy.disconnectAria(item.name)}
                  onClick={() => onToggleConnector(item.id)}
                >
                  <ConnectorBrandLogo brandKey={item.brandKey} name={item.name} logo={item.logo} />
                </button>
              ))}
              {extraInstalledCount > 0 && (
                <div className="connectors-installed-box connectors-more-box">
                  +{extraInstalledCount}
                </div>
              )}
            </>
          ) : (
            <div className="connectors-installed-empty">{copy.installedEmpty}</div>
          )}
        </div>

        <div className="connectors-search-wrapper">
          <input
            type="search"
            className="connectors-search-input"
            data-testid="connectors-search-input"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder={copy.searchPlaceholder}
            aria-label={copy.searchPlaceholder}
          />
        </div>

        <div className="connectors-section-label">
          <span>{copy.popularLabel}</span>
          <span>{chevron}</span>
        </div>

        <div className="connectors-list-group" data-testid="connectors-list">
          {filteredConnectors.length > 0 ? (
            filteredConnectors.map((item) => {
              const isConnected = connectedSet.has(item.id);
              const desc = langCode === 'ar' ? item.descAr : item.descEn;
              return (
                <div
                  key={item.id}
                  className="connectors-row"
                  data-testid={`connector-row-${item.id}`}
                >
                  <div className="connectors-row-left">
                    <div className="connectors-brand-logo">
                      <ConnectorBrandLogo brandKey={item.brandKey} name={item.name} logo={item.logo} />
                    </div>
                    <div className="connectors-row-text">
                      <div className="connectors-row-name">{item.name}</div>
                      <div className="connectors-row-desc">{desc}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    className={`connector-action-btn ${isConnected ? 'connected' : ''}`}
                    data-testid={`connector-toggle-${item.id}`}
                    aria-pressed={isConnected}
                    aria-label={isConnected ? copy.disconnectAria(item.name) : copy.connectAria(item.name)}
                    onClick={() => onToggleConnector(item.id)}
                  >
                    {isConnected ? '✓' : '+'}
                  </button>
                </div>
              );
            })
          ) : (
            <div className="connectors-empty-search">{copy.emptySearch}</div>
          )}
        </div>
      </div>
    </div>
  );
}
