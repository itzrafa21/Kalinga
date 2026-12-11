<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Create Mission - Kalinga</title>

    <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.1/font/bootstrap-icons.css">
    @vite([
        'resources/css/app.css',
        'resources/js/app.js',
        'resources/js/auth-guard.js',
        'resources/js/organization-sidebar.js',
        'resources/js/organization-logout.js',
        'resources/js/mission-create.js',
    ])
    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.2/dist/css/bootstrap.min.css" rel="stylesheet">
    <link href="https://api.mapbox.com/mapbox-gl-js/v3.0.1/mapbox-gl.css" rel="stylesheet" />
    @include('partials.org-layout-styles')

    <style>
        .create-mission-page {
            width: 100%;
            max-width: none;
            margin: 0;
            padding: 0 0 2.5rem;
            min-width: 0;
        }

        .create-mission-page .main-container {
            width: 100%;
            max-width: 100%;
            padding-left: 0;
            padding-right: 0;
            overflow-x: hidden;
        }

        .create-mission-hero {
            display: flex;
            align-items: flex-start;
            gap: 1rem;
            margin-bottom: 1.5rem;
        }

        .create-mission-hero-text h1 {
            margin: 0 0 0.35rem;
            font-size: 1.65rem;
            font-weight: 700;
            color: #1e3a2f;
            letter-spacing: -0.02em;
        }

        .create-mission-hero-text p {
            margin: 0;
            font-size: 0.95rem;
            color: #64748b;
            line-height: 1.5;
        }

        .create-mission-hero-text {
            flex: 1;
            min-width: 0;
        }

        .create-mission-form {
            display: block;
        }

        .create-mission-panel {
            background: #fff;
            border: 1px solid #e8ecef;
            border-radius: 14px;
            box-shadow: 0 1px 3px rgba(15, 36, 25, 0.06);
            overflow: hidden;
        }

        .form-block {
            padding: 0.75rem 1rem;
            border-bottom: 1px solid #eef2f0;
        }

        .form-block-title {
            display: flex;
            align-items: center;
            gap: 0.5rem;
            margin: 0 0 0.65rem;
            font-size: 1rem;
            font-weight: 600;
            color: #1e3a2f;
        }

        .form-block-title i {
            color: #15803d;
            font-size: 1.05rem;
        }

        .create-mission-form .form-label {
            font-size: 0.875rem;
            font-weight: 600;
            color: #334155;
            margin-bottom: 0.4rem;
        }

        .create-mission-form .form-control,
        .create-mission-form .form-select {
            border-radius: 10px;
            border-color: #dde3e8;
            padding: 0.55rem 0.85rem;
            font-size: 0.95rem;
        }

        .create-mission-form .form-control:focus,
        .create-mission-form .form-select:focus {
            border-color: #4ade80;
            box-shadow: 0 0 0 3px rgba(34, 197, 94, 0.15);
        }

        .create-mission-form textarea.form-control {
            min-height: 110px;
            resize: vertical;
        }

        .points-preview {
            display: inline-flex;
            align-items: center;
            gap: 0.45rem;
            margin-top: 0.65rem;
            padding: 0.45rem 0.75rem;
            border-radius: 999px;
            background: #f0fdf4;
            border: 1px solid #bbf7d0;
            font-size: 0.82rem;
            font-weight: 600;
            color: #166534;
        }

        .points-preview i {
            font-size: 0.95rem;
        }

        .form-block .map-search-wrap {
            position: relative;
            margin-bottom: 0.75rem;
        }

        .form-block #map,
        .form-block .map-wrap {
            margin-top: 0.5rem;
        }

        #locationSearch {
            padding-left: 2.35rem;
            background: #fff url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' fill='%2394a3b8' viewBox='0 0 16 16'%3E%3Cpath d='M11.742 10.344a6.5 6.5 0 1 0-1.397 1.398h-.001c.03.04.062.078.098.115l3.85 3.85a1 1 0 0 0 1.415-1.414l-3.85-3.85a1.007 1.007 0 0 0-.115-.1zM12 6.5a5.5 5.5 0 1 1-11 0 5.5 5.5 0 0 1 11 0z'/%3E%3C/svg%3E") no-repeat 12px center;
        }

        #locationSuggestions {
            position: absolute;
            z-index: 99999;
            left: 0;
            right: 0;
            background: #fff;
            border: 1px solid #e2e8f0;
            border-radius: 10px;
            box-shadow: 0 10px 24px rgba(15, 36, 25, 0.12);
            display: none;
            margin-top: 0.35rem;
            max-height: 240px;
            overflow-y: auto;
            list-style: none;
            padding: 0.35rem 0;
        }

        .map-location-suggestion {
            padding: 0.7rem 1rem;
            cursor: pointer;
            border-bottom: none;
        }

        .map-location-suggestion-title {
            font-weight: 600;
            color: #1e293b;
            font-size: 0.9rem;
        }

        .map-location-suggestion-meta {
            margin-top: 0.15rem;
            font-size: 0.78rem;
            color: #64748b;
        }

        .map-location-suggestion:hover {
            background: #f0fdf4;
        }

        .map-location-suggestion--empty {
            cursor: default;
            color: #64748b;
        }

        .map-location-suggestion--empty:hover {
            background: transparent;
        }

        #map {
            height: 320px;
            width: 100%;
            border-radius: 12px;
            border: 1px solid #dde3e8;
            overflow: hidden;
            image-rendering: -webkit-optimize-contrast;
            transform: translateZ(0);
        }

        .map-wrap {
            position: relative;
            width: 100%;
            max-width: 100%;
            margin-top: 0.5rem;
            min-width: 0;
        }

        .map-wrap #map,
        .form-block > #map,
        .form-block .map-wrap #map {
            width: 100%;
            max-width: 100%;
        }

        .map-wrap #map {
            margin-top: 0;
        }

        .mission-coverage-radius {
            margin-top: 0.85rem;
            padding: 0.85rem 1rem;
            border: 1px solid #e2e8f0;
            border-radius: 12px;
            background: #f8fafc;
        }

        .mission-coverage-radius__label {
            display: block;
            font-size: 0.88rem;
            font-weight: 700;
            color: #14532d;
            margin-bottom: 0.2rem;
        }

        .mission-coverage-radius__help {
            margin: 0 0 0.65rem;
            font-size: 0.8rem;
            color: #64748b;
        }

        .mission-coverage-radius__slider-row {
            display: flex;
            align-items: center;
            gap: 0.75rem;
        }

        .mission-coverage-radius__slider-row input[type="range"] {
            flex: 1;
            min-width: 0;
            accent-color: #16a34a;
            cursor: pointer;
        }

        .mission-coverage-radius__value {
            min-width: 4.5rem;
            text-align: right;
            font-size: 0.9rem;
            font-weight: 700;
            color: #14532d;
            white-space: nowrap;
        }

        .mission-coverage-radius__scale {
            display: flex;
            justify-content: space-between;
            margin-top: 0.35rem;
            font-size: 0.72rem;
            color: #94a3b8;
        }

        .mission-attendance-geofence {
            margin-top: 0.85rem;
            padding: 0.85rem 1rem;
            border: 1px solid #e2e8f0;
            border-radius: 12px;
            background: #f8fafc;
        }
        .mission-attendance-geofence__title {
            margin: 0 0 0.2rem;
            font-size: 0.88rem;
            font-weight: 700;
            color: #14532d;
        }
        .mission-attendance-geofence__help {
            margin: 0 0 0.75rem;
            font-size: 0.8rem;
            color: #64748b;
        }
        .mission-attendance-geofence__groups {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 0.85rem;
        }
        @media (max-width: 720px) {
            .mission-attendance-geofence__groups {
                grid-template-columns: 1fr;
            }
        }
        .mission-attendance-geofence__group {
            padding: 0.75rem;
            border: 1px solid #e2e8f0;
            border-radius: 10px;
            background: #fff;
        }
        .mission-attendance-geofence__group-title {
            margin: 0 0 0.55rem;
            font-size: 0.8rem;
            font-weight: 700;
            color: #14532d;
        }
        .mission-attendance-geofence__group-fields {
            display: grid;
            gap: 0.55rem;
        }
        .mission-attendance-geofence__group-fields--two {
            grid-template-columns: 1fr 1fr;
            gap: 0.55rem;
        }
        .mission-attendance-geofence__field label {
            display: block;
            font-size: 0.78rem;
            font-weight: 600;
            color: #334155;
            margin-bottom: 0.25rem;
        }
        .mission-attendance-geofence__field .form-control {
            max-width: 100%;
        }
        .mission-attendance-geofence__preview {
            margin: 0.55rem 0 0;
            font-size: 0.78rem;
            color: #64748b;
            line-height: 1.4;
        }

        .map-pin-hint {
            position: absolute;
            top: 12px;
            left: 12px;
            z-index: 2;
            pointer-events: none;
            display: inline-flex;
            align-items: center;
            gap: 6px;
            padding: 7px 14px;
            border-radius: 999px;
            font-size: 12px;
            font-weight: 500;
            line-height: 1.3;
            color: #1e3a2f;
            background: rgba(255, 255, 255, 0.96);
            border: 1px solid rgba(30, 58, 47, 0.12);
            box-shadow: 0 2px 10px rgba(15, 23, 42, 0.12);
        }

        .map-pin-hint .bi {
            font-size: 13px;
            color: #16a34a;
            flex-shrink: 0;
        }

        .option-card {
            padding: 0.65rem 0.75rem;
            border-radius: 12px;
            background: #f8fafc;
            border: 1px solid #e8ecef;
        }

        .option-card .form-check-input {
            width: 2.5em;
            height: 1.25em;
            cursor: pointer;
        }

        .option-card .form-check-input:checked {
            background-color: #22a447;
            border-color: #22a447;
        }

        .donation-action-btn {
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 0.45rem;
            width: 100%;
            padding: 0.7rem 1rem;
            border-radius: 10px;
            font-weight: 600;
            text-decoration: none;
            border: 1px solid transparent;
        }
        .donation-action-btn.make {
            background: #275735;
            color: #fff;
        }
        .donation-action-btn.make:hover { background: #1e4529; color: #fff; }
        .donation-action-btn.view {
            background: #0f766e;
            color: #fff;
        }
        .donation-action-btn.view:hover { background: #115e59; color: #fff; }
        .option-card .form-check-label {
            font-weight: 600;
            color: #1e3a2f;
            cursor: pointer;
        }

        .mission-image-container {
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 0.75rem;
            padding: 0.75rem;
            border: 2px dashed #cbd5e1;
            border-radius: 12px;
            background: #f8fafc;
            transition: border-color 0.2s, background 0.2s;
        }

        .mission-image-container:hover {
            border-color: #86efac;
            background: #f0fdf4;
        }

        .mission-image-container.has-image {
            border-style: solid;
            border-color: #bbf7d0;
            background: #fff;
        }

        .mission-image-preview {
            width: 100%;
            max-width: 280px;
            height: 160px;
            border-radius: 10px;
            background: #fff;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 2.5rem;
            color: #94a3b8;
            border: 1px solid #e2e8f0;
            overflow: hidden;
        }

        .mission-image-preview img {
            width: 100%;
            height: 100%;
            object-fit: cover;
        }

        .mission-image-actions {
            display: flex;
            flex-wrap: wrap;
            gap: 0.5rem;
            justify-content: center;
        }

        .mission-image-actions .btn {
            border-radius: 10px;
            font-size: 0.875rem;
            font-weight: 600;
            padding: 0.45rem 1rem;
        }

        .mission-image-hint {
            margin: 0;
            font-size: 0.8rem;
            color: #64748b;
            line-height: 1.4;
            text-align: center;
        }

        .mission-image-error {
            margin: 0;
            font-size: 0.82rem;
            color: #b91c1c;
            display: none;
            text-align: center;
        }

        .mission-image-error.is-visible {
            display: block;
        }

        .mission-docs-inline {
            margin-top: 1.15rem;
            padding-top: 1rem;
            border-top: 1px solid #e2e8f0;
        }
        .mission-docs-inline .form-block-title {
            margin-bottom: 0.65rem;
        }
        .mission-required-mark {
            color: #dc2626;
            font-weight: 700;
            margin-left: -0.15rem;
        }
        .mission-docs-info-wrap {
            position: relative;
            display: inline-flex;
            align-items: center;
            margin-left: 0.1rem;
        }
        .mission-docs-info-btn {
            border: none;
            background: transparent;
            color: #64748b;
            padding: 0.1rem;
            line-height: 1;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            border-radius: 999px;
            cursor: pointer;
            transition: color 0.15s, background 0.15s;
        }
        .mission-docs-info-btn i {
            color: inherit;
            font-size: 0.95rem;
        }
        .mission-docs-info-btn:hover,
        .mission-docs-info-btn:focus-visible,
        .mission-docs-info-wrap.is-open .mission-docs-info-btn {
            color: #15803d;
            background: #f0fdf4;
            outline: none;
        }
        .mission-docs-info-popover {
            position: absolute;
            left: 50%;
            bottom: calc(100% + 8px);
            transform: translateX(-50%);
            width: 260px;
            max-width: min(280px, calc(100vw - 2rem));
            padding: 0.65rem 0.75rem;
            border-radius: 10px;
            background: #1e293b;
            color: #f8fafc;
            font-size: 0.78rem;
            font-weight: 400;
            line-height: 1.45;
            box-shadow: 0 10px 24px rgba(15, 23, 42, 0.22);
            z-index: 50;
            display: none;
            pointer-events: none;
        }
        .mission-docs-info-popover::after {
            content: "";
            position: absolute;
            top: 100%;
            left: 50%;
            transform: translateX(-50%);
            border: 6px solid transparent;
            border-top-color: #1e293b;
        }
        .mission-docs-info-wrap:hover .mission-docs-info-popover,
        .mission-docs-info-wrap:focus-within .mission-docs-info-popover,
        .mission-docs-info-wrap.is-open .mission-docs-info-popover {
            display: block;
        }
        .mission-docs-box {
            display: flex;
            flex-direction: column;
            gap: 0.75rem;
        }
        .mission-docs-hint {
            margin: 0;
            font-size: 0.8rem;
            color: #64748b;
            line-height: 1.4;
        }
        .mission-docs-actions {
            display: flex;
            flex-wrap: wrap;
            gap: 0.5rem;
            align-items: center;
        }
        .mission-docs-actions .btn {
            border-radius: 10px;
            font-size: 0.875rem;
            font-weight: 600;
            padding: 0.45rem 1rem;
        }
        .mission-docs-list {
            display: flex;
            flex-direction: column;
            gap: 0.5rem;
        }
        .mission-doc-row {
            display: flex;
            align-items: center;
            gap: 0.65rem;
            padding: 0.65rem 0.75rem;
            border: 1px solid #bbf7d0;
            border-radius: 10px;
            background: #f8fafc;
        }
        .mission-doc-row__icon {
            width: 34px;
            height: 34px;
            border-radius: 8px;
            background: #ecfdf3;
            color: #166534;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
        }
        .mission-doc-row__meta {
            min-width: 0;
            flex: 1;
            display: flex;
            flex-direction: column;
            gap: 0.1rem;
        }
        .mission-doc-row__name {
            font-size: 0.86rem;
            font-weight: 600;
            color: #1e293b;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        .mission-doc-row__size {
            font-size: 0.75rem;
            color: #64748b;
        }
        .mission-doc-row__remove {
            border: none;
            background: #fef2f2;
            color: #b91c1c;
            border-radius: 8px;
            width: 32px;
            height: 32px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            flex-shrink: 0;
        }
        .mission-doc-row__remove:hover {
            background: #b91c1c;
            color: #fff;
        }
        .mission-docs-error {
            margin: 0;
            font-size: 0.82rem;
            color: #b91c1c;
            display: none;
        }
        .mission-docs-error.is-visible { display: block; }

        .form-panel-actions {
            display: flex;
            flex-wrap: wrap;
            justify-content: flex-end;
            align-items: center;
            gap: 0.35rem;
            padding: 0.5rem 0.75rem;
            background: #f8faf9;
            border-top: 1px solid #eef2f0;
        }

        .form-panel-actions .btn {
            border-radius: 8px;
            font-size: 0.85rem;
            /* border 1px solid #275735; */
            font-weight: 600;
            padding: 0.4rem 0.85rem;
            min-width: 0;
            line-height: 1.25;
        }

        .form-panel-actions .btn i {
            font-size: 0.9rem;
        }

        .volunteers-input {
            width: 100%;
            max-width: 100%;
        }

        .form-block-split .form-split-col {
            min-width: 0;
        }

        @media (min-width: 768px) {
            .form-block-split .form-split-col + .form-split-col {
                border-left: 1px solid #eef2f0;
                padding-left: 1rem;
            }

            .form-block-split .form-split-col:first-child {
                padding-right: 1rem;
            }
        }

        .btn-create-mission {
            background: #275735;
            border-color: #22a447;
            color: #fff;
        }

        .btn-create-mission:hover {
            background: #22a447;
            border-color: #1d8f3c;
            color: #fff;
        }

        .success-modal-overlay {
            position: fixed;
            inset: 0;
            background: rgba(15, 36, 25, 0.55);
            display: none;
            align-items: center;
            justify-content: center;
            z-index: 5000;
            padding: 1rem;
        }

        .success-modal-overlay.is-open {
            display: flex;
        }

        .success-modal-overlay[hidden] {
            display: none !important;
        }

        .success-modal {
            background: #fff;
            border-radius: 16px;
            max-width: 420px;
            width: 100%;
            padding: 1.75rem 1.5rem 1.25rem;
            text-align: center;
            box-shadow: 0 20px 50px rgba(0, 0, 0, 0.2);
        }

        .success-modal-icon {
            font-size: 3rem;
            color: #22a447;
            margin-bottom: 0.75rem;
            line-height: 1;
        }

        .success-modal h2 {
            margin: 0 0 0.5rem;
            font-size: 1.25rem;
            color: #0f2419;
        }

        .success-modal-message {
            margin: 0 0 1.25rem;
            font-size: 0.95rem;
            color: #64748b;
            line-height: 1.5;
        }

        .success-modal-confirm {
            border: none;
            border-radius: 10px;
            padding: 0.6rem 1.75rem;
            font-size: 0.95rem;
            font-weight: 600;
            cursor: pointer;
            background: #22a447;
            color: #fff;
        }

        .success-modal-confirm:hover {
            background: #1d8f3c;
        }

        .mapboxgl-canvas {
            image-rendering: -webkit-optimize-contrast !important;
        }

        @media (max-width: 992px) {
            .org-main-content:has(.create-mission-page) {
                padding: calc(65px + 1.25rem) 1rem 1.75rem;
            }
        }

        @media (max-width: 768px) {
            .org-main-content:has(.create-mission-page) {
                padding: calc(65px + 1rem) 0.75rem 1.5rem;
            }

            .create-mission-hero {
                flex-direction: row;
                align-items: center;
                gap: 0.75rem;
            }

            .create-mission-hero-text h1 {
                font-size: 1.35rem;
            }

            .create-mission-hero-text p {
                font-size: 0.88rem;
            }

            .form-block {
                padding: 0.65rem 0.75rem;
            }

            .form-block-split .form-split-col + .form-split-col {
                border-left: none;
                padding-left: 0;
                padding-top: 0.75rem;
                margin-top: 0.15rem;
                border-top: 1px solid #eef2f0;
            }

            .form-block-split .form-split-col:first-child {
                padding-right: 0;
            }

            .form-block-title {
                font-size: 0.95rem;
            }

            .form-panel-actions {
                flex-direction: column-reverse;
                align-items: stretch;
                padding: 0.45rem 0.65rem;
                gap: 0.3rem;
            }

            .form-panel-actions .btn {
                width: 100%;
                min-width: 0;
                padding: 0.45rem 0.75rem;
            }

            .volunteers-input {
                max-width: 100%;
            }

            .mission-image-preview {
                max-width: 100%;
            }

            .mission-image-actions {
                width: 100%;
            }

            .mission-image-actions .btn {
                flex: 1 1 auto;
                min-width: min(100%, 140px);
            }

            .points-preview {
                max-width: 100%;
                flex-wrap: wrap;
            }

            .map-pin-hint {
                left: 8px;
                right: 8px;
                top: 8px;
                max-width: calc(100% - 16px);
                font-size: 11px;
                padding: 6px 10px;
            }

            #map {
                height: 260px;
            }
        }

        @media (max-width: 576px) {
            .create-mission-hero {
                flex-direction: column;
                align-items: flex-start;
            }

            .create-mission-hero-text h1 {
                font-size: 1.2rem;
            }

            .create-mission-panel {
                border-radius: 12px;
            }

            .option-card {
                padding: 0.6rem 0.65rem;
            }

            .mission-image-container {
                padding: 0.65rem;
            }

            .mission-image-preview {
                height: 140px;
            }

            #map {
                height: 220px;
                border-radius: 10px;
            }

            .map-search-wrap #locationSearch {
                font-size: 16px;
            }

            .create-mission-form .form-control,
            .create-mission-form .form-select {
                font-size: 16px;
            }
        }
    </style>
</head>
<body class="org-app">
@include('partials.org-sidebar', ['activeNav' => 'missions'])
@include('partials.org-topbar', ['pageTitle' => 'Create Mission'])
<main class="org-main-content">
    <div class="container-fluid main-container">
        <div class="create-mission-page">
            <a href="/organization/dashboard" class="page-back">
                <i class="bi bi-arrow-left" aria-hidden="true"></i> Back
            </a>
            <header class="create-mission-hero">
                <div class="create-mission-hero-text">
                    <p>Fill in the details below. Your mission will be submitted for admin approval before volunteers can see it.</p>
                </div>
            </header>

            <form id="createMissionForm" class="create-mission-form">
                @csrf

                <div class="create-mission-panel">
                    <div class="form-block" aria-labelledby="section-basics">
                        <h2 class="form-block-title" id="section-basics">
                            <i class="bi bi-card-text" aria-hidden="true"></i> Enter Mission Details
                        </h2>
                        <div class="mb-3">
                            <label for="name" class="form-label">Mission name</label>
                            <input type="text" id="name" class="form-control" placeholder="e.g. Coastal cleanup drive" required>
                        </div>
                        <div class="mb-0">
                            <label for="description" class="form-label">Description</label>
                            <textarea id="description" class="form-control" rows="4" placeholder="Goals, tasks, what volunteers should bring…" required></textarea>
                        </div>
                    </div>

                    <div class="form-block" aria-labelledby="section-schedule">
                        <h2 class="form-block-title" id="section-schedule">
                            <i class="bi bi-calendar-event" aria-hidden="true"></i> Schedule
                        </h2>
                        <div class="row g-3">
                            <div class="col-md-6">
                                <label for="date" class="form-label">Start date</label>
                                <input type="date" id="date" class="form-control" required>
                            </div>
                            <div class="col-md-6">
                                <label for="start_time" class="form-label">Start time</label>
                                <input type="time" id="start_time" class="form-control" required>
                            </div>
                            <div class="col-md-6">
                                <label for="end_date" class="form-label">End date</label>
                                <input type="date" id="end_date" class="form-control" required>
                            </div>
                            <div class="col-md-6">
                                <label for="end_time" class="form-label">End time</label>
                                <input type="time" id="end_time" class="form-control" required>
                            </div>
                        </div>
                    </div>

                    <div class="form-block form-block-split">
                        <div class="row g-4">
                            <div class="col-md-6 form-split-col" aria-labelledby="section-type">
                                <h2 class="form-block-title" id="section-type">
                                    <i class="bi bi-tag" aria-hidden="true"></i> Mission type
                                </h2>
                                <label for="type" class="form-label">Type</label>
                                <select id="type" class="form-select" required>
                                    <option value="" disabled selected>Loading mission types…</option>
                                </select>
                                <p id="missionPointsPreview" class="points-preview mb-0">
                                    <i class="bi bi-star-fill" aria-hidden="true"></i>
                                    <span>Select a type and schedule to see earned points</span>
                                </p>

                                <div class="mission-docs-inline" aria-labelledby="section-documents">
                                    <h2 class="form-block-title" id="section-documents">
                                        <i class="bi bi-file-earmark-text" aria-hidden="true"></i> Documents
                                        <span class="mission-required-mark" aria-hidden="true">*</span>
                                        <span class="mission-docs-info-wrap" id="missionDocsInfoWrap">
                                            <button
                                                type="button"
                                                class="mission-docs-info-btn"
                                                id="missionDocsInfoBtn"
                                                aria-label="Document requirements"
                                                aria-expanded="false"
                                                aria-controls="missionDocsInfoPopover"
                                            >
                                                <i class="bi bi-info-circle" aria-hidden="true"></i>
                                            </button>
                                            <span class="mission-docs-info-popover" id="missionDocsInfoPopover" role="tooltip">
                                                Required: Attach at least one supporting document (PDF, DOC/DOCX, or Excel, max 50MB per file). You cannot submit this mission without attachments.
                                            </span>
                                        </span>
                                    </h2>
                                    <div class="mission-docs-box">
                                        <p class="mission-docs-hint">Upload at least one PDF, DOCX, or Excel file (required). Maximum 50MB per file.</p>
                                        <div class="mission-docs-actions">
                                            <input
                                                type="file"
                                                id="missionDocumentsInput"
                                                accept=".pdf,.doc,.docx,.xls,.xlsx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                                                multiple
                                                hidden
                                            >
                                            <button type="button" class="btn btn-outline-success" id="missionDocumentsPickBtn">
                                                <i class="bi bi-upload"></i> Add documents
                                            </button>
                                        </div>
                                        <div class="mission-docs-list" id="missionDocumentsList"></div>
                                        <p class="mission-docs-error" id="missionDocumentsError" role="alert"></p>
                                    </div>
                                </div>
                            </div>
                            <div class="col-md-6 form-split-col" aria-labelledby="section-volunteers">
                                <h2 class="form-block-title" id="section-volunteers">
                                    <i class="bi bi-people" aria-hidden="true"></i> Volunteers
                                </h2>
                                <label for="volunteers" class="form-label">Volunteers needed</label>
                                <input type="number" id="volunteers" class="form-control volunteers-input" min="1" placeholder="e.g. 10" required>
                                <div class="option-card mt-3">
                                    <div class="form-check form-switch mb-0">
                                        <input class="form-check-input" type="checkbox" id="autoAcceptVolunteers" role="switch">
                                        <label class="form-check-label" for="autoAcceptVolunteers">Auto-accept volunteers</label>
                                    </div>
                                    <p class="text-muted small mb-0 mt-2">When enabled, new applications are approved automatically. When off, you review each applicant on the Volunteers page.</p>
                                </div>
                                <div class="option-card mt-3">
                                    <label for="linkedCampaignId" class="form-label mb-1">Link Donation Campaign</label>
                                    <select id="linkedCampaignId" class="form-select" aria-describedby="linkedCampaignHelp">
                                        <option value="">None (optional)</option>
                                    </select>
                                    <p class="text-muted small mb-0 mt-2" id="linkedCampaignHelp">
                                        Optionally link a fundraising campaign from your Donation Center.
                                        <a href="/donation/campaigns/create" style="color:#15803d;font-weight:600;">Create a campaign</a>
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="form-block" aria-labelledby="section-location">
                        <h2 class="form-block-title" id="section-location">
                            <i class="bi bi-geo-alt" aria-hidden="true"></i> Set location
                        </h2>
                        <div class="map-search-wrap">
                            <input
                                type="text"
                                id="locationSearch"
                                class="form-control"
                                placeholder="Search for a school, mall, address, or place…"
                                autocomplete="off"
                                aria-label="Search location on map"
                            >
                            <ul id="locationSuggestions" role="listbox" aria-label="Location search results"></ul>
                        </div>
                        <input type="hidden" id="location" name="location">
                        <input type="hidden" id="latitude" name="latitude">
                        <input type="hidden" id="longitude" name="longitude">
                        <div id="map"></div>
                        <div class="mission-coverage-radius">
                            <label class="mission-coverage-radius__label" for="coverageRadiusMeters">Coverage radius</label>
                            <p class="mission-coverage-radius__help">Area around the pin where this mission applies. Shown as a circle on the map.</p>
                            <div class="mission-coverage-radius__slider-row">
                                <input
                                    type="range"
                                    id="coverageRadiusMeters"
                                    name="coverageRadiusMeters"
                                    min="50"
                                    max="3000"
                                    step="50"
                                    value="200"
                                    required
                                    aria-valuemin="50"
                                    aria-valuemax="3000"
                                    aria-valuenow="200"
                                    aria-describedby="coverageRadiusValue"
                                >
                                <span class="mission-coverage-radius__value" id="coverageRadiusValue">200 m</span>
                            </div>
                            <div class="mission-coverage-radius__scale" aria-hidden="true">
                                <span>50 m</span>
                                <span>3 km</span>
                            </div>
                        </div>
                        <div class="mission-attendance-geofence" aria-labelledby="attendanceGeofenceTitle">
                            <h3 class="mission-attendance-geofence__title" id="attendanceGeofenceTitle">Attendance rules</h3>
                            <p class="mission-attendance-geofence__help">GPS check-in and check-out rules for volunteers. Separate from map coverage radius.</p>
                            <div class="mission-attendance-geofence__groups">
                                <div class="mission-attendance-geofence__group">
                                    <h4 class="mission-attendance-geofence__group-title">Check-in</h4>
                                    <div class="mission-attendance-geofence__group-fields">
                                        <div class="mission-attendance-geofence__field">
                                            <label for="checkInRadiusMeters">Radius (meters)</label>
                                            <input type="number" class="form-control" id="checkInRadiusMeters" name="checkInRadiusMeters" min="10" max="3000" step="1" value="50" required>
                                        </div>
                                    </div>
                                    <p class="mission-attendance-geofence__preview" id="checkInRadiusPreview">Volunteers can check in within 50 m of the pin.</p>
                                </div>
                                <div class="mission-attendance-geofence__group">
                                    <h4 class="mission-attendance-geofence__group-title">Check-out</h4>
                                    <div class="mission-attendance-geofence__group-fields">
                                        <div class="mission-attendance-geofence__field">
                                            <label for="checkOutRadiusMeters">Radius (meters)</label>
                                            <input type="number" class="form-control" id="checkOutRadiusMeters" name="checkOutRadiusMeters" min="10" max="3000" step="1" value="50" required>
                                        </div>
                                        <div class="mission-attendance-geofence__group-fields mission-attendance-geofence__group-fields--two">
                                            <div class="mission-attendance-geofence__field">
                                                <label for="checkOutMinutesBefore">Minutes before end</label>
                                                <input type="number" class="form-control" id="checkOutMinutesBefore" name="checkOutMinutesBefore" min="15" max="180" step="1" value="15" required>
                                            </div>
                                            <div class="mission-attendance-geofence__field">
                                                <label for="checkOutMinutesAfter">Minutes after end</label>
                                                <input type="number" class="form-control" id="checkOutMinutesAfter" name="checkOutMinutesAfter" min="15" max="180" step="1" value="15" required>
                                            </div>
                                        </div>
                                    </div>
                                    <p class="mission-attendance-geofence__preview" id="checkOutRulesPreview">Volunteers can check out within 50 m, from 15 min before to 15 min after mission end.</p>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="form-block" aria-labelledby="section-image">
                        <h2 class="form-block-title" id="section-image">
                            <i class="bi bi-image" aria-hidden="true"></i> Upload poster
                            <span class="mission-required-mark" aria-hidden="true">*</span>
                        </h2>
                        <div class="mission-image-container" id="missionImageContainer">
                            <div class="mission-image-preview" id="missionImagePreview">
                                <span id="missionImagePlaceholder"><i class="bi bi-camera"></i></span>
                            </div>
                            <div class="mission-image-actions">
                                <input type="file" id="missionImageInput" accept="image/jpeg,image/png,image/webp,image/gif,.jpg,.jpeg,.png,.webp,.gif" hidden>
                                <button type="button" class="btn btn-outline-success" onclick="document.getElementById('missionImageInput').click()">
                                    <i class="bi bi-upload"></i> Upload image
                                </button>
                                <button type="button" class="btn btn-outline-danger" id="removeMissionImage" hidden>
                                    <i class="bi bi-trash"></i> Remove
                                </button>
                            </div>
                            <p class="mission-image-hint">Required. Supported formats: JPG, PNG, WebP, GIF. Maximum 10MB.</p>
                            <p class="mission-image-error" id="missionImageError" role="alert"></p>
                        </div>
                    </div>

                    <div class="form-panel-actions">
                        <button type="button" class="btn btn-light" onclick="window.location.href='/organization/dashboard'">Cancel</button>
                        <button type="submit" class="btn btn-primary btn-create-mission">
                            <i class="bi bi-send"></i> Submit mission
                        </button>
                    </div>
                </div>
            </form>
        </div>
    </div>
</main>

<div
    id="missionSuccessModal"
    class="success-modal-overlay"
    hidden
    aria-modal="true"
    role="dialog"
    aria-labelledby="missionSuccessModalTitle"
>
    <div class="success-modal" role="document">
        <div class="success-modal-icon" aria-hidden="true">
            <i class="bi bi-check-circle-fill"></i>
        </div>
        <h2 id="missionSuccessModalTitle">Mission submitted</h2>
        <p class="success-modal-message" id="missionSuccessModalMessage">
            Your mission was submitted successfully. It is now pending admin approval and will be visible to volunteers once approved.
        </p>
        <div class="success-modal-actions">
            <button type="button" class="success-modal-confirm" id="missionSuccessModalOk">OK</button>
        </div>
    </div>
</div>

<script>
  (function () {
    const FORM_KEY = "kalinga-create-mission-form";
    const fields = ["name", "description", "type", "date", "end_date", "start_time", "end_time", "volunteers", "linkedCampaignId", "locationSearch", "location", "latitude", "longitude", "coverageRadiusMeters", "checkInRadiusMeters", "checkOutRadiusMeters", "checkOutMinutesBefore", "checkOutMinutesAfter"];

    function collectForm() {
      const data = {};
      fields.forEach((id) => {
        const el = document.getElementById(id);
        if (el) data[id] = el.value || "";
      });
      const auto = document.getElementById("autoAcceptVolunteers");
      data.autoAccept = auto ? auto.checked === true : false;
      return data;
    }

    function hasFormContent(data) {
      return !!(data && (data.name || data.description || data.date || data.end_date || data.location || data.volunteers || data.type));
    }

    function persistForm() {
      const data = collectForm();
      if (!hasFormContent(data)) {
        try {
          const existing = JSON.parse(sessionStorage.getItem(FORM_KEY) || "null");
          if (hasFormContent(existing)) return;
        } catch (err) {}
      }
      try {
        sessionStorage.setItem(FORM_KEY, JSON.stringify(data));
      } catch (err) {}
    }

    const nav = performance.getEntriesByType("navigation")[0];
    const reloaded = !nav || nav.type === "reload";
    const returning = sessionStorage.getItem("kalinga-mission-donation-keep") === "1";

    if (!reloaded && !returning) {
      sessionStorage.removeItem(FORM_KEY);
    } else {
      try {
        const saved = JSON.parse(sessionStorage.getItem(FORM_KEY) || "null");
        if (hasFormContent(saved)) {
          fields.forEach((id) => {
            const el = document.getElementById(id);
            if (el && saved[id] != null) el.value = saved[id];
          });
          const auto = document.getElementById("autoAcceptVolunteers");
          if (auto) auto.checked = saved.autoAccept === true;
        }
      } catch (err) {}
    }

    const form = document.getElementById("createMissionForm");
    form?.addEventListener("input", persistForm);
    form?.addEventListener("change", persistForm);
    const keepFormForDonation = () => {
      persistForm();
      sessionStorage.setItem("kalinga-mission-donation-keep", "1");
      sessionStorage.setItem("kalinga-mission-donation-return-url", "/missions/create");
    };
    document.getElementById("openMissionDonationBtn")?.addEventListener("click", keepFormForDonation);
    document.getElementById("viewMissionDonationBtn")?.addEventListener("click", keepFormForDonation);
    window.addEventListener("pagehide", persistForm);
    if (reloaded || !returning) {
      sessionStorage.setItem("kalinga-mission-donation-return-url", "/missions/create");
      sessionStorage.setItem("kalinga-create-donation-session", String(Date.now()));
      sessionStorage.removeItem("kalinga-mission-donation-keep");
      sessionStorage.removeItem("kalinga-create-donation-added");
      sessionStorage.removeItem("kalinga-mission-donation-enabled");
      localStorage.removeItem("kalinga-mission-donation-enabled");
      sessionStorage.removeItem("kalinga-mission-donation-draft");
      localStorage.removeItem("kalinga-mission-donation-draft");
    }
  })();
</script>
<script src="https://api.mapbox.com/mapbox-gl-js/v3.0.1/mapbox-gl.js"></script>
@vite(['resources/js/mission-map.js'])
</body>
</html>
