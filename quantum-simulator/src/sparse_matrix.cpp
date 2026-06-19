#include "quantum/sparse_matrix.h"
#include <stdexcept>
#include <cmath>
#include <algorithm>

namespace quantum {

SparseMatrix::SparseMatrix() : rows_(0), cols_(0) {}

SparseMatrix::SparseMatrix(Index rows, Index cols) : rows_(rows), cols_(cols) {}

SparseMatrix SparseMatrix::Identity(Index n) {
    SparseMatrix result(n, n);
    for (Index i = 0; i < n; ++i) {
        result.set(i, i, ComplexValue(1.0, 0.0));
    }
    return result;
}

SparseMatrix SparseMatrix::KroneckerProduct(const SparseMatrix& a, const SparseMatrix& b) {
    SparseMatrix result(a.rows_ * b.rows_, a.cols_ * b.cols_);
    
    for (Index i = 0; i < a.values_.size(); ++i) {
        Index ar = a.row_indices_[i];
        Index ac = a.col_indices_[i];
        ComplexValue av = a.values_[i];
        
        for (Index j = 0; j < b.values_.size(); ++j) {
            Index br = b.row_indices_[j];
            Index bc = b.col_indices_[j];
            ComplexValue bv = b.values_[j];
            
            Index rr = ar * b.rows_ + br;
            Index rc = ac * b.cols_ + bc;
            result.set(rr, rc, av * bv);
        }
    }
    
    return result;
}

SparseMatrix SparseMatrix::FromDense(const std::vector<std::vector<ComplexValue>>& dense) {
    if (dense.empty()) return SparseMatrix(0, 0);
    
    Index rows = dense.size();
    Index cols = dense[0].size();
    SparseMatrix result(rows, cols);
    
    for (Index r = 0; r < rows; ++r) {
        for (Index c = 0; c < cols; ++c) {
            const auto& val = dense[r][c];
            if (std::abs(val.real) > 1e-15 || std::abs(val.imag) > 1e-15) {
                result.set(r, c, val);
            }
        }
    }
    
    return result;
}

void SparseMatrix::set(Index row, Index col, const ComplexValue& value) {
    if (row >= rows_ || col >= cols_) {
        throw std::out_of_range("SparseMatrix index out of range");
    }
    
    Index key = getFlatIndex(row, col);
    auto it = coord_to_index_.find(key);
    
    if (it != coord_to_index_.end()) {
        values_[it->second] = value;
    } else {
        coord_to_index_[key] = values_.size();
        row_indices_.push_back(row);
        col_indices_.push_back(col);
        values_.push_back(value);
    }
}

ComplexValue SparseMatrix::get(Index row, Index col) const {
    if (row >= rows_ || col >= cols_) {
        throw std::out_of_range("SparseMatrix index out of range");
    }
    
    Index key = getFlatIndex(row, col);
    auto it = coord_to_index_.find(key);
    
    if (it != coord_to_index_.end()) {
        return values_[it->second];
    }
    return ComplexValue(0.0, 0.0);
}

std::vector<ComplexValue> SparseMatrix::multiply(const std::vector<ComplexValue>& vec) const {
    if (vec.size() != cols_) {
        throw std::invalid_argument("Vector size mismatch for matrix multiplication");
    }
    
    std::vector<ComplexValue> result(rows_, ComplexValue(0.0, 0.0));
    
    for (Index i = 0; i < values_.size(); ++i) {
        Index r = row_indices_[i];
        Index c = col_indices_[i];
        result[r] = result[r] + values_[i] * vec[c];
    }
    
    return result;
}

SparseMatrix SparseMatrix::multiply(const SparseMatrix& other) const {
    if (cols_ != other.rows_) {
        throw std::invalid_argument("Matrix dimensions mismatch for multiplication");
    }
    
    SparseMatrix result(rows_, other.cols_);
    
    std::unordered_map<Index, std::vector<std::pair<Index, ComplexValue>>> row_entries;
    for (Index i = 0; i < values_.size(); ++i) {
        row_entries[row_indices_[i]].emplace_back(col_indices_[i], values_[i]);
    }
    
    std::unordered_map<Index, std::vector<std::pair<Index, ComplexValue>>> col_entries;
    for (Index j = 0; j < other.values_.size(); ++j) {
        col_entries[other.col_indices_[j]].emplace_back(other.row_indices_[j], other.values_[j]);
    }
    
    for (const auto& [r, left_elems] : row_entries) {
        for (const auto& [c, right_elems] : col_entries) {
            ComplexValue sum(0.0, 0.0);
            for (const auto& [k1, v1] : left_elems) {
                for (const auto& [k2, v2] : right_elems) {
                    if (k1 == k2) {
                        sum = sum + v1 * v2;
                    }
                }
            }
            if (std::abs(sum.real) > 1e-15 || std::abs(sum.imag) > 1e-15) {
                result.set(r, c, sum);
            }
        }
    }
    
    return result;
}

SparseMatrix SparseMatrix::adjoint() const {
    SparseMatrix result(cols_, rows_);
    
    for (Index i = 0; i < values_.size(); ++i) {
        ComplexValue conj_val(values_[i].real, -values_[i].imag);
        result.set(col_indices_[i], row_indices_[i], conj_val);
    }
    
    return result;
}

void SparseMatrix::applyToVector(std::vector<ComplexValue>& vec) const {
    if (vec.size() != cols_) {
        throw std::invalid_argument("Vector size mismatch");
    }
    
    std::vector<ComplexValue> result(rows_, ComplexValue(0.0, 0.0));
    
    for (Index i = 0; i < values_.size(); ++i) {
        Index r = row_indices_[i];
        Index c = col_indices_[i];
        result[r] = result[r] + values_[i] * vec[c];
    }
    
    vec = std::move(result);
}

} 
