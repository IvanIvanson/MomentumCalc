  // Константы
        const G_COPPER = 4.5e4;
        const FRICTION_COEFF_BASE = 0.15;
        const DEFAULT_CORRECTION = 0.1;

        let chart = null;
        let mobileChart = null;
        let showHysteresis = false;
        let calibrationData = {
            kFactor: DEFAULT_CORRECTION,
            frictionCoeff: FRICTION_COEFF_BASE,
            effectiveContact: 0.3,
            calibrated: false
        };

        // Инициализация
        document.addEventListener('DOMContentLoaded', function() {
            // Загрузка калибровки
            loadCalibration();
            
            // Обновление UI
            updateCalibrationUI();
            
            // Инициализация тултипов
            const tooltipTriggerList = [].slice.call(document.querySelectorAll('[data-bs-toggle="tooltip"]'));
            tooltipTriggerList.map(function(tooltipTriggerEl) {
                return new bootstrap.Tooltip(tooltipTriggerEl);
            });
            
            // Обработчики событий
            document.getElementById('clampingForce').addEventListener('input', function() {
                updateSliderUI();
            });
            
            document.getElementById('correctionFactor').addEventListener('input', function() {
                calibrationData.kFactor = this.value / 100;
                updateCalibrationUI();
            });
            
            document.getElementById('hysteresisToggle').addEventListener('change', function() {
                showHysteresis = this.checked;
            });
            
            // Обработчики для калибровки
            document.getElementById('frictionCoeff').addEventListener('input', function() {
                calibrationData.frictionCoeff = parseFloat(this.value);
            });
            
            document.getElementById('effectiveContact').addEventListener('input', function() {
                calibrationData.effectiveContact = parseFloat(this.value);
            });
            
            // Автоматический расчет при изменении параметров
            const autoCalcInputs = ['wireSection', 'cableLength', 'wireCount', 'zeroMomentAngle', 'maxAngle'];
            autoCalcInputs.forEach(id => {
                document.getElementById(id).addEventListener('input', function() {
                    setTimeout(calculate, 300); // Дебаунсинг
                });
            });
            
            // Первоначальный расчет
            calculate();
            
            // Обработчик темы
            document.getElementById('themeToggle').addEventListener('click', toggleTheme);
            
            // Проверка темы системы
            if (window.matchMedia('(prefers-color-scheme: dark)').matches) {
                document.documentElement.setAttribute('data-bs-theme', 'dark');
                updateThemeIcon();
            }
        });

        // Управление темой
        function toggleTheme() {
            const currentTheme = document.documentElement.getAttribute('data-bs-theme');
            const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
            document.documentElement.setAttribute('data-bs-theme', newTheme);
            localStorage.setItem('theme', newTheme);
            updateThemeIcon();
            
            // Обновляем график
            if (chart) {
                chart.destroy();
                chart = null;
            }
            if (mobileChart) {
                mobileChart.destroy();
                mobileChart = null;
            }
            calculate();
        }

        function updateThemeIcon() {
            const theme = document.documentElement.getAttribute('data-bs-theme');
            const icon = document.getElementById('themeIcon');
            icon.className = theme === 'dark' ? 'bi bi-sun-fill' : 'bi bi-moon-stars-fill';
        }

        // Калибровка
        function loadCalibration() {
            const saved = localStorage.getItem('cableCalibration');
            if (saved) {
                try {
                    calibrationData = JSON.parse(saved);
                } catch (e) {
                    console.log('Не удалось загрузить калибровку');
                }
            }
        }

        function saveCalibration() {
            calibrationData.calibrated = true;
            localStorage.setItem('cableCalibration', JSON.stringify(calibrationData));
            
            // Показать уведомление
            showNotification('Калибровка сохранена!', 'success');
        }

        function resetCalibration() {
            calibrationData = {
                kFactor: DEFAULT_CORRECTION,
                frictionCoeff: FRICTION_COEFF_BASE,
                effectiveContact: 0.3,
                calibrated: false
            };
            updateCalibrationUI();
            localStorage.removeItem('cableCalibration');
            calculate();
            
            showNotification('Калибровка сброшена', 'warning');
        }

        function updateCalibrationUI() {
            const kValue = calibrationData.kFactor;
            document.getElementById('correctionFactor').value = kValue * 100;
            document.getElementById('correctionValue').textContent = kValue.toFixed(2);
            document.getElementById('kValue').textContent = kValue.toFixed(2);
            document.getElementById('correctionProgress').style.width = (kValue * 100) + '%';
            document.getElementById('currentKFactor').textContent = kValue.toFixed(2);
            
            document.getElementById('frictionCoeff').value = calibrationData.frictionCoeff;
            document.getElementById('effectiveContact').value = calibrationData.effectiveContact;
        }

        function updateSliderUI() {
            const forceValue = document.getElementById('clampingForce').value;
            document.getElementById('forceValue').textContent = forceValue + '%';
            document.getElementById('forceProgress').style.width = forceValue + '%';
        }

        function autoCalibrate() {
            const angle1 = parseFloat(document.getElementById('expAngle1').value) || 90;
            const moment1 = parseFloat(document.getElementById('expMoment1').value) || 0.4;
            const angle2 = parseFloat(document.getElementById('expAngle2').value) || 180;
            const moment2 = parseFloat(document.getElementById('expMoment2').value) || 0.8;
            
            const theoreticalMoment1 = calculateTheoreticalMoment(angle1);
            const theoreticalMoment2 = calculateTheoreticalMoment(angle2);
            
            const k1 = theoreticalMoment1 > 0 ? moment1 / theoreticalMoment1 : DEFAULT_CORRECTION;
            const k2 = theoreticalMoment2 > 0 ? moment2 / theoreticalMoment2 : DEFAULT_CORRECTION;
            
            calibrationData.kFactor = (k1 + k2) / 2;
            
            // Автоматическая подстройка коэффициента трения
            if (moment2 > moment1 && theoreticalMoment2 > theoreticalMoment1) {
                const expSlope = (moment2 - moment1) / (angle2 - angle1);
                const theorySlope = (theoreticalMoment2 - theoreticalMoment1) / (angle2 - angle1);
                if (theorySlope > 0) {
                    calibrationData.frictionCoeff *= (expSlope / theorySlope);
                    calibrationData.frictionCoeff = Math.max(0.05, Math.min(0.5, calibrationData.frictionCoeff));
                }
            }
            
            updateCalibrationUI();
            calculate();
            
            showNotification(`Автокалибровка завершена! K = ${calibrationData.kFactor.toFixed(3)}`, 'success');
        }

        function calculateTheoreticalMoment(angleDeg) {
            const wireSection = parseFloat(document.getElementById('wireSection').value);
            const cableLength = parseFloat(document.getElementById('cableLength').value);
            const wireCount = parseInt(document.getElementById('wireCount').value);
            const zeroMomentAngle = parseFloat(document.getElementById('zeroMomentAngle').value);
            
            const wireDiameter = Math.sqrt((4 * wireSection) / Math.PI);
            const polarMoment = (Math.PI * Math.pow(wireDiameter, 4)) / 32;
            const copperStiffness = (G_COPPER * polarMoment) / cableLength;
            const totalCopperStiffness = wireCount * copperStiffness;
            
            const angleRad = angleDeg * Math.PI / 180;
            const zeroMomentRad = zeroMomentAngle * Math.PI / 180;
            
            return (totalCopperStiffness / 10) * (angleRad - zeroMomentRad);
        }

        function calculate() {
            // Получение параметров
            const wireSection = parseFloat(document.getElementById('wireSection').value);
            const cableLength = parseFloat(document.getElementById('cableLength').value);
            const wireCount = parseInt(document.getElementById('wireCount').value);
            const clampingForce = parseInt(document.getElementById('clampingForce').value) / 100;
            const zeroMomentAngle = parseFloat(document.getElementById('zeroMomentAngle').value);
            const maxAngle = parseFloat(document.getElementById('maxAngle').value);
            
            // Валидация
            if (isNaN(wireSection) || wireSection <= 0 || 
                isNaN(cableLength) || cableLength <= 0 || 
                isNaN(wireCount) || wireCount <= 0) {
                showWarning('Пожалуйста, проверьте входные данные');
                return;
            }
            
            // Расчет параметров
            const wireDiameter = Math.sqrt((4 * wireSection) / Math.PI);
            const polarMoment = (Math.PI * Math.pow(wireDiameter, 4)) / 32;
            const copperStiffness = (G_COPPER * polarMoment) / cableLength;
            const totalCopperStiffness = wireCount * copperStiffness;
            
            // Расчет жесткости трения
            const baseFrictionStiffness = 513 * calibrationData.effectiveContact;
            const lengthCorrection = 100 / cableLength;
            const frictionStiffnessBase = baseFrictionStiffness * lengthCorrection * calibrationData.frictionCoeff / FRICTION_COEFF_BASE;
            const effectiveFrictionStiffness = frictionStiffnessBase * (1 + clampingForce) / 2;
            
            // Суммарная жесткость
            const totalStiffness = (totalCopperStiffness + effectiveFrictionStiffness) / 10;
            const calibratedStiffness = totalStiffness * calibrationData.kFactor;
            
            // Расчет моментов
            const dataPoints = 19; // Оптимизировано для производительности
            const angleStep = maxAngle / (dataPoints - 1);
            
            const angles = [];
            const calibratedMoments = [];
            const theoreticalMoments = [];
            const momentsUp = [];
            const momentsDown = [];

            for (let i = 0; i < dataPoints; i++) {
                const angleDeg = i * angleStep;
                const angleRad = angleDeg * Math.PI / 180;
                const zeroMomentRad = zeroMomentAngle * Math.PI / 180;
                
                const theoreticalMoment = totalStiffness * (angleRad - zeroMomentRad);
                const calibratedMoment = theoreticalMoment * calibrationData.kFactor;
                
                angles.push(angleDeg);
                calibratedMoments.push(calibratedMoment);
                theoreticalMoments.push(theoreticalMoment);
                
                const hysteresisOffset = effectiveFrictionStiffness * 0.25 * (angleRad - zeroMomentRad) / 10 * calibrationData.kFactor;
                momentsUp.push(calibratedMoment - hysteresisOffset);
                momentsDown.push(calibratedMoment + hysteresisOffset);
            }
            
            // Обновление результатов
            document.getElementById('stiffnessValue').textContent = calibratedStiffness.toFixed(3);
            document.getElementById('wireDiameter').textContent = wireDiameter.toFixed(3);
            
            const index90 = Math.min(Math.round(90 / angleStep), calibratedMoments.length - 1);
            const index180 = Math.min(Math.round(180 / angleStep), calibratedMoments.length - 1);
            
            document.getElementById('moment90').textContent = calibratedMoments[index90].toFixed(3);
            document.getElementById('moment180').textContent = calibratedMoments[index180].toFixed(3);
            
            // Обновление графиков
            updateChart(angles, calibratedMoments, momentsUp, momentsDown);
            updateMobileChart(angles, calibratedMoments, momentsUp, momentsDown);
            updateTable(angles, calibratedMoments, theoreticalMoments);
            
            // Проверка предупреждений
            checkWarnings(wireDiameter, wireCount, clampingForce);
        }

        function updateChart(angles, moments, momentsUp, momentsDown) {
            const ctx = document.getElementById('momentChart').getContext('2d');
            
            if (chart) {
                chart.destroy();
            }
            
            const datasets = [{
                label: 'Момент (калиброванный)',
                data: moments.map((m, i) => ({x: angles[i], y: m})),
                borderColor: 'rgba(67, 97, 238, 1)',
                backgroundColor: 'rgba(67, 97, 238, 0.1)',
                borderWidth: 3,
                fill: true,
                tension: 0.3,
                pointRadius: 0,
                pointHoverRadius: 5
            }];
            
            if (showHysteresis) {
                datasets.push({
                    label: 'Закручивание',
                    data: momentsUp.map((m, i) => ({x: angles[i], y: m})),
                    borderColor: 'rgba(46, 196, 182, 0.8)',
                    borderWidth: 2,
                    borderDash: [5, 5],
                    fill: false,
                    tension: 0.3,
                    pointRadius: 0
                });
                
                datasets.push({
                    label: 'Раскручивание',
                    data: momentsDown.map((m, i) => ({x: angles[i], y: m})),
                    borderColor: 'rgba(231, 29, 54, 0.8)',
                    borderWidth: 2,
                    borderDash: [5, 5],
                    fill: false,
                    tension: 0.3,
                    pointRadius: 0
                });
            }
            
            chart = new Chart(ctx, {
                type: 'line',
                data: { datasets: datasets },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    interaction: {
                        mode: 'index',
                        intersect: false
                    },
                    scales: {
                        x: {
                            type: 'linear',
                            position: 'bottom',
                            title: {
                                display: true,
                                text: 'Угол поворота, °',
                                color: getComputedStyle(document.documentElement).getPropertyValue('--dark-color')
                            },
                            grid: {
                                color: 'rgba(0, 0, 0, 0.05)'
                            },
                            ticks: {
                                callback: value => value + '°'
                            }
                        },
                        y: {
                            title: {
                                display: true,
                                text: 'Момент, Н·см',
                                color: getComputedStyle(document.documentElement).getPropertyValue('--dark-color')
                            },
                            grid: {
                                color: 'rgba(0, 0, 0, 0.05)'
                            },
                            ticks: {
                                callback: value => value.toFixed(2)
                            }
                        }
                    },
                    plugins: {
                        tooltip: {
                            mode: 'index',
                            intersect: false,
                            callbacks: {
                                label: context => `${context.dataset.label}: ${context.parsed.y.toFixed(3)} Н·см`
                            }
                        },
                        legend: {
                            position: 'top',
                            labels: {
                                padding: 20,
                                usePointStyle: true
                            }
                        }
                    }
                }
            });
        }

        function updateMobileChart(angles, moments, momentsUp, momentsDown) {
            const ctx = document.getElementById('mobileMomentChart').getContext('2d');
            
            if (mobileChart) {
                mobileChart.destroy();
            }
            
            mobileChart = new Chart(ctx, {
                type: 'line',
                data: {
                    labels: angles,
                    datasets: [{
                        label: 'Момент',
                        data: moments,
                        borderColor: 'rgba(67, 97, 238, 1)',
                        backgroundColor: 'rgba(67, 97, 238, 0.1)',
                        borderWidth: 2,
                        fill: true
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    scales: {
                        y: {
                            beginAtZero: true
                        }
                    }
                }
            });
        }

        function updateTable(angles, calibratedMoments, theoreticalMoments) {
            const tableBody = document.getElementById('tableBody');
            tableBody.innerHTML = '';
            
            // Показываем 7 точек в таблице
            const step = Math.max(1, Math.floor(angles.length / 7));
            
            for (let i = 0; i < angles.length; i += step) {
                const row = document.createElement('tr');
                const ratio = theoreticalMoments[i] !== 0 ? (calibratedMoments[i] / theoreticalMoments[i]).toFixed(3) : '0.000';
                
                row.innerHTML = `
                    <td>${angles[i].toFixed(0)}°</td>
                    <td>${calibratedMoments[i].toFixed(3)}</td>
                    <td>${theoreticalMoments[i].toFixed(3)}</td>
                    <td><span class="badge bg-info">${ratio}</span></td>
                `;
                
                tableBody.appendChild(row);
            }
        }

        function checkWarnings(wireDiameter, wireCount, clampingForce) {
            const warningDiv = document.getElementById('warningMessage');
            const warningText = document.getElementById('warningText');
            let warnings = [];
            
            if (wireCount > 50) {
                warnings.push('Большое количество жил (> 50) может повлиять на точность.');
            }
            
            if (clampingForce < 0.35) {
                warnings.push('Низкая сила затяжки бандажа (< 35%) может привести к проскальзыванию.');
            }
            
            if (warnings.length > 0) {
                warningText.textContent = warnings.join(' ');
                warningDiv.style.display = 'block';
            } else {
                warningDiv.style.display = 'none';
            }
        }

        function showWarning(message) {
            const warningDiv = document.getElementById('warningMessage');
            const warningText = document.getElementById('warningText');
            warningText.textContent = message;
            warningDiv.style.display = 'block';
            
            setTimeout(() => {
                warningDiv.style.display = 'none';
            }, 5000);
        }

        function showNotification(message, type = 'info') {
            // Создаем временное уведомление
            const alert = document.createElement('div');
            alert.className = `alert alert-${type} alert-dismissible fade show position-fixed`;
            alert.style.cssText = 'top: 20px; right: 20px; z-index: 9999; min-width: 300px;';
            alert.innerHTML = `
                <i class="bi bi-${type === 'success' ? 'check-circle' : 'info-circle'} me-2"></i>
                ${message}
                <button type="button" class="btn-close" data-bs-dismiss="alert"></button>
            `;
            
            document.body.appendChild(alert);
            
            setTimeout(() => {
                alert.remove();
            }, 3000);
        }