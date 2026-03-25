import { Client } from "https://cdn.jsdelivr.net/npm/@gradio/client/+esm";

document.addEventListener('DOMContentLoaded', () => {
    // ==========================================
    // 1. CONFIGURATION
    // ==========================================
    const API_ENDPOINT = "/api/generate";
    const CAMPAIGN_ADS = [
        "ads/ad1.svg",
        "ads/ad2.svg",
        "ads/ad3.svg"
    ];

    // New set of ads exclusively for the loading screen
    const LOADING_ADS = [
        "ads/loading1.svg",
        "ads/loading2.svg",
        "ads/loading3.svg"
    ];

    // DOM Elements
    const elements = {
        dropZone1: document.getElementById('drop-zone-1'),
        imageUpload1: document.getElementById('image-upload-1'),
        imagePreview1: document.getElementById('image-preview-1'),
        generateBtn: document.getElementById('generate-btn'),
        btnSpinner: document.getElementById('btn-spinner'),
        btnText: document.querySelector('.btn-text'),
        cropperModal: document.getElementById('cropper-modal'),
        cropperImage: document.getElementById('cropper-image'),
        cropSaveBtn: document.getElementById('crop-save-btn'),
        cropCancelBtn: document.getElementById('crop-cancel-btn'),
        collageCanvas: document.getElementById('collage-canvas'),
        collagePreview: document.getElementById('collage-preview'),
        resultImage: document.getElementById('result-image'),
        loadingState: document.getElementById('loading-state'),
        emptyState: document.getElementById('empty-state'),
        actionBar: document.getElementById('action-bar'),
        adImage: document.getElementById('permanent-ad-image'),
        download916Btn: document.getElementById('download-916-btn'),
        download45Btn: document.getElementById('download-45-btn'),
        step1Input: document.getElementById('step-1-input'),
        step2Output: document.getElementById('step-2-output'),
        captionContainer: document.getElementById('caption-container'),
        copyBtn: document.getElementById('copy-btn'),
        captionText: document.getElementById('caption-text'),
        loadingAdImage: document.getElementById('loading-ad-image')
    };

    let cropperInstance = null, currentTarget = null, face1 = null, face2 = null, finalFile = null;
    let loadingAdTimer = null;

    // Load fixed candidate image
    const candidateImg = new Image();
    candidateImg.src = 'candidate.jpg';

    // Load social media border images
    const border916 = new Image();
    border916.src = 'border_9_16.jpg';
    const border45 = new Image();
    border45.src = 'border_4_5.jpg';
    candidateImg.onload = () => {
        const tempCanvas = document.createElement('canvas');
        tempCanvas.width = 512;
        tempCanvas.height = 512;
        const ctx = tempCanvas.getContext('2d');
        const scale = Math.max(512 / candidateImg.width, 512 / candidateImg.height);
        const nw = candidateImg.width * scale;
        const nh = candidateImg.height * scale;
        const x = (512 - nw) / 2;
        const y = (512 - nh) / 2;
        ctx.drawImage(candidateImg, x, y, nw, nh);
        face2 = tempCanvas;
        updateCollage(); // Call updateCollage in case Face 1 is already loaded
    };

    // --- Upload & Crop Logic ---
    const setupUpload = (zone, input, num) => {
        zone.onclick = () => input.click();
        input.onchange = (e) => {
            const file = e.target.files[0];
            if (file) {
                const reader = new FileReader();
                reader.onload = (ev) => {
                    currentTarget = num;
                    elements.cropperImage.src = ev.target.result;
                    elements.cropperModal.style.display = 'flex';
                    if (cropperInstance) cropperInstance.destroy();
                    cropperInstance = new Cropper(elements.cropperImage, { aspectRatio: 1, viewMode: 1 });
                };
                reader.readAsDataURL(file);
            }
        };
    };

    setupUpload(elements.dropZone1, elements.imageUpload1, 1);

    elements.cropSaveBtn.onclick = () => {
        const canvas = cropperInstance.getCroppedCanvas({ width: 512, height: 512 });
        face1 = canvas;
        elements.imagePreview1.src = canvas.toDataURL('image/jpeg', 0.8);
        elements.imagePreview1.style.display = 'block';

        elements.cropperModal.style.display = 'none';
        cropperInstance.destroy();
        updateCollage();
    };

    function updateCollage() {
        if (face1 && face2) {
            elements.collagePreview.style.display = 'block';
            elements.collageCanvas.width = 1024;
            elements.collageCanvas.height = 512;
            const ctx = elements.collageCanvas.getContext('2d');
            ctx.drawImage(face1, 0, 0, 512, 512);
            ctx.drawImage(face2, 512, 0, 512, 512);
            elements.generateBtn.disabled = false;
            elements.collageCanvas.toBlob(blob => {
                finalFile = new File([blob], "input.jpg", { type: "image/jpeg" });
            }, 'image/jpeg', 0.7);
        }
    }

    // ==========================================
    // FIXED: Result Unwrapper
    // ==========================================
    function showResult(raw) {
        console.log("[DEBUG] Unwrapping:", raw);
        let url = "";

        if (typeof raw === 'string') {
            url = raw;
        } else if (raw && typeof raw === 'object') {
            // This specifically fixes the {type: 'image_url', image_url: {...}} case
            if (raw.image_url && raw.image_url.url) {
                url = raw.image_url.url;
            } else if (raw.url) {
                url = raw.url;
            } else if (raw.data && raw.data[0]) {
                url = raw.data[0].url || raw.data[0];
            }
        }

        if (!url || typeof url !== 'string' || (!url.startsWith('http') && !url.startsWith('data:'))) {
            console.error("Critical: Extraction failed for:", raw);
            throw new Error("Could not extract a valid image link from the AI response.");
        }

        // Apply to UI
        if (loadingAdTimer) clearInterval(loadingAdTimer);
        elements.loadingState.style.display = 'none';
        elements.emptyState.style.display = 'none';
        elements.resultImage.crossOrigin = "Anonymous"; // Required for canvas export later if URL is cross-origin
        elements.resultImage.src = url;
        elements.resultImage.onload = () => {
            elements.resultImage.style.display = 'block';
            elements.actionBar.style.display = 'flex';
            if (elements.captionContainer) {
                elements.captionContainer.style.display = 'block';
            }
        };
    }

    // --- Social Media Export Logic ---
    function downloadStitched(borderImg, canvasWidth, canvasHeight, generatedImgElement) {
        const canvas = document.createElement('canvas');
        canvas.width = canvasWidth;
        canvas.height = canvasHeight;
        const ctx = canvas.getContext('2d');

        // 1. Draw Border (or fallback color if border is missing/failed)
        if (borderImg.complete && borderImg.naturalWidth > 0) {
            ctx.drawImage(borderImg, 0, 0, canvasWidth, canvasHeight);
        } else {
            // Draw a nice dark campaign color if border images aren't found
            ctx.fillStyle = '#1D3557';
            ctx.fillRect(0, 0, canvasWidth, canvasHeight);
            ctx.fillStyle = '#FFFFFF';
            ctx.font = '40px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('Please add border images to the folder!', canvasWidth / 2, 100);
        }

        // 2. Draw 1:1 Generated Image at the Center
        // We will make the generated image slightly smaller than the canvas limits
        const padding = canvasWidth > 1500 ? 150 : 100; // padding to let border show
        const size = Math.min(canvasWidth, canvasHeight) - (padding * 2);
        const x = (canvasWidth - size) / 2;
        const y = (canvasHeight - size) / 2;

        // Draw image
        ctx.drawImage(generatedImgElement, x, y, size, size);

        // 3. Trigger Download
        const a = document.createElement('a');
        a.download = `campaign_caricature_${canvasWidth}x${canvasHeight}.jpg`;
        a.href = canvas.toDataURL('image/jpeg', 0.9);
        a.click();
    }

    elements.download916Btn.onclick = () => {
        // Dimensions: 1080 x 1920 (9:16 Instagram Story)
        downloadStitched(border916, 1080, 1920, elements.resultImage);
    };

    elements.download45Btn.onclick = () => {
        // Dimensions: 1080 x 1350 (4:5 Instagram Portrait)
        downloadStitched(border45, 1080, 1350, elements.resultImage);
    };

    // --- Generation Logic ---
    elements.generateBtn.onclick = async () => {
        elements.generateBtn.disabled = true;
        elements.btnText.style.display = 'none';
        elements.btnSpinner.style.display = 'block';

        // UI Flow Transition
        if (elements.step1Input && elements.step2Output) {
            elements.step1Input.style.display = 'none';
            elements.step2Output.style.display = 'block';
        }

        elements.loadingState.style.display = 'flex';
        elements.emptyState.style.display = 'none';
        elements.resultImage.style.display = 'none';
        elements.actionBar.style.display = 'none';
        if (elements.captionContainer) elements.captionContainer.style.display = 'none';

        // Start loading ad cycle
        if (elements.loadingAdImage) {
            let loadingAdIndex = 0;
            elements.loadingAdImage.src = LOADING_ADS[0];
            elements.loadingAdImage.style.opacity = 1;
            loadingAdTimer = setInterval(() => {
                elements.loadingAdImage.style.opacity = 0;
                setTimeout(() => {
                    loadingAdIndex = (loadingAdIndex + 1) % LOADING_ADS.length;
                    elements.loadingAdImage.src = LOADING_ADS[loadingAdIndex];
                    elements.loadingAdImage.style.opacity = 1;
                }, 500);
            }, 3000);
        }

        try {
            const res = await callBackend(finalFile);
            showResult(res);
        } catch (err) {
            if (loadingAdTimer) clearInterval(loadingAdTimer);
            console.error("[Process Error]", err);
            alert("Error: " + err.message);

            // Revert UI flow
            if (elements.step1Input && elements.step2Output) {
                elements.step1Input.style.display = 'block';
                elements.step2Output.style.display = 'none';
            }

            elements.loadingState.style.display = 'none';
            elements.emptyState.style.display = 'block';
            elements.generateBtn.disabled = false;
            elements.btnSpinner.style.display = 'none';
            elements.btnText.style.display = 'block';
        }
    };

    async function callBackend(file) {
        const toBase64 = (f) => new Promise((resolve) => {
            const r = new FileReader();
            r.onload = () => resolve(r.result);
            r.readAsDataURL(f);
        });

        const base64 = await toBase64(file);
        const response = await fetch(API_ENDPOINT, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                messages: [{
                    role: "user",
                    content: [
                        { type: "text", text: "Ultra-realistic, hyper-detailed, premium quality caricature of two people on a vibrant political campaign stage. Both characters are looking directly at the camera with large, enthusiastic smiles, each showing a clear 'thumbs up' gesture. Exceptional lighting. Generate a perfect 1:1 square aspect ratio image." },
                        { type: "image_url", image_url: { url: base64 } }
                    ]
                }]
            })
        });

        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`API Error: ${errorText}`);
        }

        const json = await response.json();
        const msg = json.choices?.[0]?.message;

        if (msg?.content && Array.isArray(msg.content)) {
            return msg.content.find(p => p.type === 'image_url') || msg.content[0];
        }
        if (msg?.images?.[0]) return msg.images[0];

        return msg?.content || "";
    }

    // --- Permanent Ad Carousel ---
    let currentAdIndex = 0;
    if (elements.adImage) {
        setInterval(() => {
            elements.adImage.style.opacity = 0;
            setTimeout(() => {
                currentAdIndex = (currentAdIndex + 1) % CAMPAIGN_ADS.length;
                elements.adImage.src = CAMPAIGN_ADS[currentAdIndex];
                elements.adImage.style.opacity = 1;
            }, 500);
        }, 4000);
    }

    // --- Copy Caption Logic ---
    if (elements.copyBtn && elements.captionText) {
        elements.copyBtn.onclick = () => {
            elements.captionText.select();
            document.execCommand('copy');
            const originalText = elements.copyBtn.innerText;
            elements.copyBtn.innerText = '✅ Copied!';
            setTimeout(() => {
                elements.copyBtn.innerText = originalText;
            }, 2000);
        };
    }
});